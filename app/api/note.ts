import type { NoteMeta } from '~/types/note'

interface ParseResponse extends Partial<NoteMeta> {
  error?: string
}

interface ErrorResponse {
  error?: string
}

export interface ZipPayload {
  urls: string[]
  fallbacks: string[]
  liveUrls: string[]
  title: string
}

export interface GifOptions {
  width?: number
  fps?: number
  seconds?: number
}

/** 通过本地服务代理拉取图片，绕过跨域与防盗链限制 */
export function proxyImage(url: string, fallback?: string): string {
  const query = `url=${encodeURIComponent(url)}`
  return fallback
    ? `/api/image?${query}&fallback=${encodeURIComponent(fallback)}`
    : `/api/image?${query}`
}

/** 视频代理地址，服务端透传 Range，iOS 才能内联播放 */
export function proxyVideo(url: string): string {
  return `/api/video?url=${encodeURIComponent(url)}`
}

/** 动图地址：服务端返回 image/gif，移动端可长按保存到相册 */
export function gifHref(url: string, options: GifOptions = {}): string {
  const params = new URLSearchParams({ url })
  if (options.width) params.set('w', String(options.width))
  if (options.fps) params.set('fps', String(options.fps))
  if (options.seconds) params.set('sec', String(options.seconds))
  return `/api/gif?${params.toString()}`
}

export function gifDownloadHref(url: string, name: string, options: GifOptions = {}): string {
  return `${gifHref(url, options)}&download=1&name=${encodeURIComponent(name)}`
}

/** 代理地址 + 附件下载响应头，用于直接下载 */
export function downloadHref(url: string, fallback: string | undefined, name: string): string {
  return `${proxyImage(url, fallback)}&download=1&name=${encodeURIComponent(name)}`
}

export function videoDownloadHref(url: string, name: string): string {
  return `${proxyVideo(url)}&download=1&name=${encodeURIComponent(name)}`
}

export async function parseNote(text: string): Promise<NoteMeta> {
  const res = await fetch('/api/parse', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text }),
  })
  const data = (await res.json().catch(() => ({}))) as ParseResponse
  if (!res.ok) throw new Error(data.error || `解析失败（HTTP ${res.status}）`)
  // 无图片的纯文字笔记同样可以提取文案，不再视为失败
  return { ...data, images: Array.isArray(data.images) ? data.images : [] } as NoteMeta
}

export async function requestZip(payload: ZipPayload): Promise<Blob> {
  const res = await fetch('/api/download', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as ErrorResponse
    throw new Error(data.error || `下载失败（HTTP ${res.status}）`)
  }
  return res.blob()
}
