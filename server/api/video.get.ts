import { NoteError, buildImageHeaders, sanitizeName } from '../utils/core'
import { isAllowedImageUrl } from '../utils/binary'
import { fail } from '../utils/http'
import { getCachedVideo, parseRangeHeader } from '../utils/video'

/**
 * 视频代理：缓存完整视频并按 Range 返回。
 * Safari 只有在服务端支持分段请求时才能内联播放，同时 iOS 播放会连续请求多个分段，
 * 缓存后可避免每次都回源到 CDN。
 */
export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const target = typeof query.url === 'string' ? query.url : ''
    if (!isAllowedImageUrl(target)) throw new NoteError('包含无效的视频地址')

    if (query.download) {
      const base = sanitizeName(
        typeof query.name === 'string' ? query.name.replace(/\.[a-z0-9]+$/i, '') : 'video',
        'video',
      )
      setResponseHeader(
        event,
        'content-disposition',
        `attachment; filename*=UTF-8''${encodeURIComponent(`${base}.mp4`)}`,
      )
    }

    const cached = await getCachedVideo(target)
    if (cached) {
      const total = cached.data.length
      setResponseHeader(event, 'content-type', cached.contentType)
      setResponseHeader(event, 'accept-ranges', 'bytes')
      setResponseHeader(event, 'cache-control', 'public, max-age=3600')

      const range = parseRangeHeader(getRequestHeader(event, 'range'), total)
      if (range === 'invalid') {
        setResponseStatus(event, 416)
        setResponseHeader(event, 'content-range', `bytes */${total}`)
        return ''
      }
      if (range) {
        const chunk = cached.data.subarray(range.start, range.end + 1)
        setResponseStatus(event, 206)
        setResponseHeader(event, 'content-range', `bytes ${range.start}-${range.end}/${total}`)
        setResponseHeader(event, 'content-length', chunk.length)
        return chunk
      }
      setResponseHeader(event, 'content-length', total)
      return cached.data
    }

    // 视频过大时不缓存，保持原有的分段透传
    const range = getRequestHeader(event, 'range')
    const headers = buildImageHeaders(process.env.XHS_COOKIE)
    if (range) headers.range = range

    let upstream: Response
    try {
      upstream = await fetch(target, {
        headers,
        signal: AbortSignal.timeout(60_000),
      })
    } catch {
      throw new NoteError('视频获取失败，请稍后重试')
    }

    if (!upstream.ok) {
      await upstream.body?.cancel()
      throw new NoteError('视频获取失败，请稍后重试')
    }
    if (!upstream.body) throw new NoteError('视频内容为空')

    setResponseStatus(event, upstream.status)
    setResponseHeader(event, 'content-type', upstream.headers.get('content-type') ?? 'video/mp4')
    for (const key of ['content-length', 'content-range', 'accept-ranges']) {
      const value = upstream.headers.get(key)
      if (value) setResponseHeader(event, key, value)
    }
    if (!upstream.headers.get('accept-ranges')) {
      setResponseHeader(event, 'accept-ranges', 'bytes')
    }
    setResponseHeader(event, 'cache-control', 'public, max-age=3600')

    return sendStream(event, upstream.body)
  } catch (error) {
    return fail(event, error)
  }
})
