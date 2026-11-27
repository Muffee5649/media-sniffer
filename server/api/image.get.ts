import { NoteError, detectExt, sanitizeName } from '../utils/core'
import { fetchBinary } from '../utils/binary'
import { fail } from '../utils/http'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const target = typeof query.url === 'string' ? query.url : ''
    const fallback = typeof query.fallback === 'string' ? query.fallback : undefined

    const result = await fetchBinary(target, fallback, process.env.XHS_COOKIE)
    if (!result) throw new NoteError('图片获取失败，请稍后重试')

    setResponseHeader(event, 'content-type', result.contentType ?? 'image/jpeg')
    setResponseHeader(event, 'content-length', result.data.length)
    setResponseHeader(event, 'cache-control', 'public, max-age=3600')

    if (query.download) {
      const requested = typeof query.name === 'string' ? query.name : 'image'
      // 用实际返回的类型修正扩展名，避免原图格式与请求名不一致
      const base = sanitizeName(requested.replace(/\.[a-z0-9]+$/i, ''), 'image')
      const name = `${base}.${detectExt(result.contentType, result.usedUrl)}`
      setResponseHeader(
        event,
        'content-disposition',
        `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      )
    }

    return result.data
  } catch (error) {
    return fail(event, error)
  }
})
