import { NoteError, buildImageHeaders } from './core'

/** 单个视频的缓存上限，超过后仍走透传，避免占满内存 */
const MAX_FILE = 40 * 1024 * 1024
/** 进程内缓存总量，按最近最少使用淘汰 */
const MEMORY_LIMIT = 128 * 1024 * 1024

export interface CachedVideo {
  data: Buffer
  contentType: string
}

const memory = new Map<string, CachedVideo>()
const inflight = new Map<string, Promise<CachedVideo | null>>()
let memoryBytes = 0

function remember(key: string, entry: CachedVideo): void {
  if (entry.data.length > MEMORY_LIMIT / 2 || memory.has(key)) return
  memory.set(key, entry)
  memoryBytes += entry.data.length
  while (memoryBytes > MEMORY_LIMIT) {
    const oldest = memory.keys().next().value
    if (!oldest) break
    memoryBytes -= memory.get(oldest)?.data.length ?? 0
    memory.delete(oldest)
  }
}

async function download(target: string): Promise<CachedVideo | null> {
  const res = await fetch(target, {
    headers: buildImageHeaders(process.env.XHS_COOKIE),
    signal: AbortSignal.timeout(60_000),
  })

  if (!res.ok) {
    await res.body?.cancel()
    throw new NoteError('视频获取失败，请稍后重试')
  }
  if (!res.body) throw new NoteError('视频内容为空')

  const declared = Number(res.headers.get('content-length') ?? 0)
  if (declared > MAX_FILE) {
    await res.body.cancel()
    return null
  }

  const contentType = res.headers.get('content-type') ?? 'video/mp4'
  const reader = res.body.getReader()
  const chunks: Buffer[] = []
  let total = 0

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (!value) continue
    total += value.byteLength
    if (total > MAX_FILE) {
      await reader.cancel()
      return null
    }
    chunks.push(Buffer.from(value))
  }

  if (total === 0) throw new NoteError('视频内容为空')
  return { data: Buffer.concat(chunks, total), contentType }
}

/**
 * 读取实况视频并缓存：同一地址只回源一次。
 * iOS 播放视频会连续发出多次 Range 请求，缓存后都直接命中内存，
 * 用户重复播放或切换图片时不再等待回源。
 * 返回 null 表示文件过大，调用方应退回透传。
 */
export async function getCachedVideo(target: string): Promise<CachedVideo | null> {
  const hit = memory.get(target)
  if (hit) {
    // 命中后移到队尾，保持 LRU 顺序
    memory.delete(target)
    memory.set(target, hit)
    return hit
  }

  const running = inflight.get(target)
  if (running) return running

  const task = download(target)
    .then((entry) => {
      if (entry) remember(target, entry)
      return entry
    })
    .finally(() => inflight.delete(target))

  inflight.set(target, task)
  return task
}

export type RangeResult = { start: number; end: number } | null | 'invalid'

/** 解析单段 Range 请求；无法识别时返回 null，表示返回完整内容 */
export function parseRangeHeader(header: string | undefined, size: number): RangeResult {
  if (!header) return null
  const matched = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!matched) return null

  const [, rawStart, rawEnd] = matched
  if (!rawStart && !rawEnd) return 'invalid'

  let start: number
  let end: number
  if (!rawStart) {
    const suffix = Number(rawEnd)
    if (!Number.isFinite(suffix) || suffix <= 0) return 'invalid'
    start = Math.max(size - suffix, 0)
    end = size - 1
  } else {
    start = Number(rawStart)
    end = rawEnd ? Number(rawEnd) : size - 1
  }

  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
    return 'invalid'
  }
  return { start, end: Math.min(end, size - 1) }
}
