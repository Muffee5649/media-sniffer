import { NoteError, detectExt, sanitizeName } from '../utils/core'
import { fetchBinary, isAllowedImageUrl } from '../utils/binary'
import { fail, readJsonBody } from '../utils/http'
import { createZip } from '../utils/zip'

const MAX_IMAGES = 60

interface DownloadBody {
  urls?: unknown
  fallbacks?: unknown
  liveUrls?: unknown
  title?: unknown
}

export default defineEventHandler(async (event) => {
  const cookie = process.env.XHS_COOKIE
  try {
    const body = await readJsonBody<DownloadBody>(event)
    const urls: unknown[] = Array.isArray(body.urls) ? body.urls : []
    const fallbacks: unknown[] = Array.isArray(body.fallbacks) ? body.fallbacks : []
    const liveUrls: unknown[] = Array.isArray(body.liveUrls) ? body.liveUrls : []
    const title = typeof body.title === 'string' ? body.title : ''

    if (urls.length === 0) throw new NoteError('请先选择要下载的图片')
    if (urls.length > MAX_IMAGES) throw new NoteError(`一次最多下载 ${MAX_IMAGES} 张`)
    if (!urls.every(isAllowedImageUrl)) throw new NoteError('包含无效的图片地址')
    if (!liveUrls.every((item) => item === '' || isAllowedImageUrl(item))) {
      throw new NoteError('包含无效的实况视频地址')
    }

    const entries: { index: number; data: Buffer; ext: string }[] = []
    const videos: { index: number; data: Buffer; ext: string }[] = []
    let cursor = 0

    async function worker(): Promise<void> {
      while (cursor < urls.length) {
        const index = cursor++
        const result = await fetchBinary(
          urls[index] as string,
          fallbacks[index] as string | undefined,
          cookie,
        )
        if (result) {
          entries.push({
            index,
            data: result.data,
            ext: detectExt(result.contentType, result.usedUrl),
          })
        }
      }
    }

    await Promise.all(Array.from({ length: Math.min(4, urls.length) }, worker))

    const liveTasks = liveUrls
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => typeof item === 'string' && item.length > 0)

    await Promise.all(
      liveTasks.map(async ({ item, index }) => {
        const result = await fetchBinary(item as string, undefined, cookie)
        if (result) {
          videos.push({
            index,
            data: result.data,
            ext: detectExt(result.contentType, result.usedUrl),
          })
        }
      }),
    )

    if (entries.length === 0) throw new NoteError('图片下载失败，请稍后重试')

    entries.sort((a, b) => a.index - b.index)
    videos.sort((a, b) => a.index - b.index)
    const zip = createZip([
      ...entries.map((entry, i) => ({
        name: `image_${String(i + 1).padStart(2, '0')}.${entry.ext}`,
        data: entry.data,
      })),
      ...videos.map((video) => ({
        name: `image_${String(video.index + 1).padStart(2, '0')}_live.${video.ext}`,
        data: video.data,
      })),
    ])

    const filename = `${sanitizeName(title, 'xiaohongshu')}.zip`
    setResponseHeader(event, 'content-type', 'application/zip')
    setResponseHeader(event, 'content-length', zip.length)
    setResponseHeader(
      event,
      'content-disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
    )
    setResponseHeader(event, 'cache-control', 'no-store')

    return zip
  } catch (error) {
    return fail(event, error)
  }
})
