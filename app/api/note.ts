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

/** 通过本地服务代理拉取图片，绕过跨域与防盗链限制 */
export function proxyImage(url: string, fallback?: string): string {
  const query = `url=${encodeURIComponent(url)}`
  return fallback
    ? `/api/image?${query}&fallback=${encodeURIComponent(fallback)}`
    : `/api/image?${query}`
}

/** 代理地址 + 附件下载响应头，用于直接下载 */
export function downloadHref(url: string, fallback: string | undefined, name: string): string {
  return `${proxyImage(url, fallback)}&download=1&name=${encodeURIComponent(name)}`
}

export async function parseNote(text: string): Promise<NoteMeta> {
  const res = await fetch('/api/parse', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text }),
  })
  const data = (await res.json().catch(() => ({}))) as ParseResponse
  if (!res.ok) throw new Error(data.error || `解析失败（HTTP ${res.status}）`)
  if (!Array.isArray(data.images) || data.images.length === 0) {
    throw new Error('该笔记没有可提取的图片')
  }
  return data as NoteMeta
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
