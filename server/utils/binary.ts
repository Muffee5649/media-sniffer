import { buildImageHeaders } from './core'

const HEIC_TYPE = /heic|heif/i

export interface BinaryResult {
  data: Buffer
  contentType: string | null
  usedUrl: string
}

export function isAllowedImageUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname.endsWith('.xhscdn.com')
  } catch {
    return false
  }
}

/**
 * 拉取远端资源；遇到 HEIC/HEIF 原图时改用 CDN 的 JPEG 转换版本，
 * 否则浏览器无法显示、下载后也打不开。
 */
export async function fetchBinary(
  target: string,
  fallback?: string | null,
  cookie?: string,
): Promise<BinaryResult | null> {
  const candidates = [target, fallback].filter(isAllowedImageUrl)

  for (const candidate of candidates) {
    let upstream = await fetch(candidate, {
      headers: buildImageHeaders(cookie),
      signal: AbortSignal.timeout(30_000),
    })
    if (!upstream.ok) {
      await upstream.body?.cancel()
      continue
    }

    let contentType = upstream.headers.get('content-type')
    let usedUrl = candidate

    if (HEIC_TYPE.test(contentType ?? '') && !candidate.includes('imageView2')) {
      const jpgUrl = `${candidate}?imageView2/2/format/jpg`
      const converted = await fetch(jpgUrl, {
        headers: buildImageHeaders(cookie),
        signal: AbortSignal.timeout(30_000),
      })
      if (converted.ok) {
        await upstream.body?.cancel()
        upstream = converted
        contentType = converted.headers.get('content-type')
        usedUrl = jpgUrl
      }
    }

    return { data: Buffer.from(await upstream.arrayBuffer()), contentType, usedUrl }
  }

  return null
}
