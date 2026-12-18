import { NoteError, sanitizeName } from '../utils/core'
import { isAllowedImageUrl } from '../utils/binary'
import { createGif } from '../utils/gif'
import { hasFfmpeg } from '../utils/ffmpeg'
import { fail } from '../utils/http'

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value)
  if (!Number.isFinite(num)) return fallback
  return Math.min(max, Math.max(min, Math.round(num)))
}

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const target = typeof query.url === 'string' ? query.url : ''

    if (!isAllowedImageUrl(target)) throw new NoteError('包含无效的视频地址')
    if (!hasFfmpeg()) throw new NoteError('服务端未启用动图转码，可通过 FFMPEG_PATH 指定 ffmpeg')

    const data = await createGif(target, {
      width: clampNumber(query.w, 360, 200, 720),
      fps: clampNumber(query.fps, 10, 6, 15),
      seconds: clampNumber(query.sec, 3, 1, 6),
    })

    setResponseHeader(event, 'content-type', 'image/gif')
    setResponseHeader(event, 'content-length', data.length)
    setResponseHeader(event, 'cache-control', 'public, max-age=86400')

    // 默认内联返回，移动端才能按图片渲染并长按保存到相册；只有显式下载才加附件头
    if (query.download) {
      const base = sanitizeName(
        typeof query.name === 'string' ? query.name.replace(/\.[a-z0-9]+$/i, '') : 'image',
        'image',
      )
      setResponseHeader(
        event,
        'content-disposition',
        `attachment; filename*=UTF-8''${encodeURIComponent(`${base}.gif`)}`,
      )
    }

    return data
  } catch (error) {
    return fail(event, error)
  }
})
