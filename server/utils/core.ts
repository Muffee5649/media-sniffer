/** 小红书笔记解析核心逻辑，供 CLI 与 Nuxt 服务端共用 */

export const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

const SHORT_LINK_HOSTS = new Set(['xhslink.com', 'xhslink.cn'])
const MAX_REDIRECTS = 5
const STATE_MARKER = 'window.__INITIAL_STATE__='

/** 兜底 CDN 域名：无法从签名地址推导时使用 */
const FALLBACK_IMAGE_ORIGIN = 'https://sns-img-qc.xhscdn.com'

export class NoteError extends Error {}

export interface NoteImage {
  /** 原图地址（无平台水印、全分辨率；可能是 HEIC） */
  url: string
  /** 缩略图地址（原图缩放并转 JPEG） */
  thumbUrl?: string
  /** 预览地址（原图缩放并转 JPEG） */
  displayUrl?: string
  /** 原图不可用时的兜底地址（固定 CDN 域名拼接） */
  fallbackUrl?: string
  /** 实况图对应的视频地址（mp4） */
  livePhotoUrl?: string
  width?: number
  height?: number
  livePhoto?: boolean
}

export interface NoteMeta {
  noteId: string
  title: string
  desc: string
  author: string
  type: string
  images: NoteImage[]
  sourceUrl: string
}

export function buildHeaders(cookie?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'user-agent': MOBILE_UA,
    accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'accept-language': 'zh-CN,zh;q=0.9',
    referer: 'https://www.xiaohongshu.com/',
  }
  if (cookie) headers.cookie = cookie
  return headers
}

export function buildImageHeaders(cookie?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'user-agent': MOBILE_UA,
    accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
    referer: 'https://www.xiaohongshu.com/',
  }
  if (cookie) headers.cookie = cookie
  return headers
}

/**
 * 从一段分享文案里提取小红书链接。
 * 文案可能残留多条历史链接（旧链接在前、刚粘贴的新链接在后），取最后一条，避免解析到上一篇笔记。
 */
export function extractShareUrl(text: string): string | null {
  const matches = text.match(/https?:\/\/[^\s"'<>，。；、）)】\]]+/g) ?? []
  const hits = matches.filter((item) => {
    try {
      const host = new URL(item).hostname
      return SHORT_LINK_HOSTS.has(host) || host.endsWith('xiaohongshu.com')
    } catch {
      return false
    }
  })
  return hits[hits.length - 1] ?? null
}

/** 跟随 xhslink 短链的重定向，得到真实笔记地址 */
export async function resolveShareUrl(input: string, cookie?: string): Promise<URL> {
  let url: URL
  try {
    url = new URL(input.trim())
  } catch {
    throw new NoteError(`链接格式不正确: ${input}`)
  }

  for (let i = 0; i < MAX_REDIRECTS; i++) {
    if (!SHORT_LINK_HOSTS.has(url.hostname)) break

    const res = await fetch(url, {
      redirect: 'manual',
      headers: buildHeaders(cookie),
    })
    await res.body?.cancel()

    const location = res.headers.get('location')
    if (!location) break
    url = new URL(location, url)
  }

  if (SHORT_LINK_HOSTS.has(url.hostname)) {
    throw new NoteError('短链解析失败，未拿到笔记地址')
  }
  return url
}

export function extractNoteId(url: URL): string {
  const matched = url.pathname.match(/\/(?:discovery\/item|explore|note)\/([0-9a-zA-Z]{24})/)
  const noteId = matched?.[1] ?? url.searchParams.get('noteId') ?? ''
  if (!noteId) throw new NoteError('无法从链接中解析笔记 ID')
  return noteId
}

/** 解析页面内联的 window.__INITIAL_STATE__ */
function parseInitialState(html: string): any | null {
  const index = html.indexOf(STATE_MARKER)
  if (index < 0) return null

  const start = html.indexOf('{', index + STATE_MARKER.length)
  if (start < 0) return null
  const end = html.indexOf('</script>', start)
  if (end < 0) return null

  // SSR 输出里会直接嵌入 JS 的 undefined，替换成 null 才能按 JSON 解析
  const raw = html.slice(start, end).replace(/\bundefined\b/g, 'null')
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function pickNote(state: any, noteId: string): any | null {
  return (
    state?.noteData?.data?.noteData ??
    state?.note?.noteDetailMap?.[noteId]?.note ??
    state?.noteDetailMap?.[noteId]?.note ??
    state?.noteData?.data?.note ??
    null
  )
}

function toHttps(url: string): string {
  return url.replace(/^http:/, 'https:')
}

/**
 * 由 fileId 构造原图地址：优先复用签名地址的域名（平台换域名无需改代码），
 * 推导失败或域名不合法时退回固定 CDN 域名，后者作为兜底地址返回。
 */
function resolveOriginalUrl(
  fileId: string,
  signedUrl?: string,
): { url: string; fallbackUrl?: string } {
  const fallbackUrl = `${FALLBACK_IMAGE_ORIGIN}/${fileId}`
  if (!signedUrl) return { url: fallbackUrl }

  try {
    const { hostname, origin } = new URL(toHttps(signedUrl))
    if (hostname.endsWith('.xhscdn.com')) {
      const url = `${origin}/${fileId}`
      // 推导出的域名与兜底域名相同时无需重复请求
      return { url, fallbackUrl: url === fallbackUrl ? undefined : fallbackUrl }
    }
  } catch {
    // 签名地址异常，走固定域名
  }
  return { url: fallbackUrl }
}

function extractImages(note: any): NoteImage[] {
  const list: any[] = note?.imageList ?? note?.image_list ?? []
  const images: NoteImage[] = []

  for (const item of list) {
    const infoList: any[] = Array.isArray(item?.infoList) ? item.infoList : []
    const preferred =
      infoList.find((info) => info?.imageScene === 'H5_DTL') ?? infoList[0] ?? null
    const preview = infoList.find((info) => info?.imageScene === 'H5_PRV') ?? null
    const h5Url: string | undefined =
      preferred?.url ?? item?.urlDefault ?? item?.urlPre ?? item?.url

    // fileId 可直接拼出 CDN 原图：优先用签名地址的域名，固定域名作为兜底
    const fileId: string = typeof item?.fileId === 'string' ? item.fileId.trim() : ''
    const resolved = fileId ? resolveOriginalUrl(fileId, h5Url) : null
    const originalUrl = resolved?.url ?? ''

    const url = originalUrl || (h5Url ? toHttps(h5Url) : '')
    if (!url) continue

    // 实况图的视频流（h264/h265/av1，优先 defaultStream）
    const streams: any[] = Array.isArray(item?.stream?.h264) ? item.stream.h264 : []
    const liveStream =
      streams.find((stream) => stream?.defaultStream === 1) ??
      streams.find((stream) => stream?.masterUrl)
    const livePhotoUrl: string | undefined =
      item?.livePhoto && liveStream?.masterUrl ? toHttps(liveStream.masterUrl) : undefined

    images.push({
      url,
      // 原图可能是 HEIC，浏览器无法直接显示；统一让缩略图/预览走后端转 JPEG
      thumbUrl: originalUrl
        ? `${originalUrl}?imageView2/2/w/720/format/jpg`
        : preview?.url
          ? toHttps(preview.url)
          : url,
      displayUrl: originalUrl
        ? `${originalUrl}?imageView2/2/w/1440/format/jpg`
        : undefined,
      fallbackUrl: resolved?.fallbackUrl,
      livePhotoUrl,
      width: item?.width,
      height: item?.height,
      livePhoto: Boolean(item?.livePhoto),
    })
  }
  return images
}

export function sanitizeName(name: string, fallback: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|\r\n\t]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
  return cleaned || fallback
}

export function detectExt(contentType: string | null, url: string): string {
  const type = (contentType ?? '').toLowerCase()
  if (type.includes('png')) return 'png'
  if (type.includes('webp')) return 'webp'
  if (type.includes('gif')) return 'gif'
  if (type.includes('avif')) return 'avif'
  if (type.includes('heic') || type.includes('heif')) return 'heic'
  if (type.includes('mp4')) return 'mp4'

  const suffix = url.split('!').pop() ?? ''
  const fromSuffix = suffix.match(/(jpg|jpeg|png|webp|avif)/i)?.[1]
  if (fromSuffix) return fromSuffix.toLowerCase() === 'jpeg' ? 'jpg' : fromSuffix.toLowerCase()

  const fromPath = new URL(url).pathname.split('.').pop() ?? ''
  return fromPath && fromPath.length <= 5 ? fromPath : 'jpg'
}

export async function fetchNote(
  url: URL,
  noteId: string,
  cookie?: string,
): Promise<NoteMeta> {
  const res = await fetch(url, { redirect: 'follow', headers: buildHeaders(cookie) })
  const html = await res.text()
  const finalUrl = res.url

  if (finalUrl.includes('/404')) {
    const final = new URL(finalUrl)
    const code = final.searchParams.get('errorCode') ?? final.searchParams.get('error_code') ?? ''
    const msg = final.searchParams.get('errorMsg') ?? final.searchParams.get('error_msg') ?? ''
    throw new NoteError(
      `笔记不可访问${code ? `（错误码 ${code}）` : ''}${msg ? `：${msg}` : '：笔记不存在或已被删除'}`,
    )
  }

  if (html.includes('xhs_sec_server')) {
    throw new NoteError('请求被安全校验拦截，请稍后重试')
  }

  const state = parseInitialState(html)
  if (!state) {
    if (finalUrl.includes('/login')) {
      throw new NoteError('该笔记需要登录才能查看，请配置 XHS_COOKIE 后重试')
    }
    throw new NoteError('页面结构已变化，未能解析笔记数据')
  }

  const note = pickNote(state, noteId)
  if (!note) {
    const errorQuery = state?.noteData?.errorNoteData?.routeQuery
    const code = errorQuery?.code
    if (code && String(code) !== '200') {
      throw new NoteError(`笔记不可访问（错误码 ${code}）：笔记不存在、已被删除或仅限登录查看`)
    }
    throw new NoteError('笔记不存在或已被删除')
  }

  return {
    noteId,
    title: note.title || '',
    desc: note.desc || '',
    author: note.user?.nickname || note.user?.nickName || '',
    type: note.type || 'normal',
    images: extractImages(note),
    sourceUrl: url.toString(),
  }
}
