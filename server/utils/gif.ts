import { createHash } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NoteError } from './core'
import { fetchBinary, isAllowedImageUrl } from './binary'
import { runFfmpeg } from './ffmpeg'

/** 转码结果落盘缓存，避免同一张图被反复请求时重复解码 */
const CACHE_DIR = join(tmpdir(), 'media-sniffer-gif')
const MEMORY_LIMIT = 40 * 1024 * 1024
const MAX_CONCURRENT = 2

export interface GifOptions {
  width: number
  fps: number
  seconds: number
}

const memory = new Map<string, Buffer>()
let memoryBytes = 0

function cacheKey(url: string, options: GifOptions): string {
  const raw = `${url}|${options.width}|${options.fps}|${options.seconds}`
  return createHash('sha1').update(raw).digest('hex')
}

function remember(key: string, data: Buffer): void {
  if (data.length > MEMORY_LIMIT / 2 || memory.has(key)) return
  memory.set(key, data)
  memoryBytes += data.length
  while (memoryBytes > MEMORY_LIMIT) {
    const oldest = memory.keys().next().value
    if (!oldest) break
    memoryBytes -= memory.get(oldest)?.length ?? 0
    memory.delete(oldest)
  }
}

let active = 0
const pending: Array<() => void> = []

/** ffmpeg 很吃 CPU，同时只跑固定数量的任务，其余排队 */
async function withSlot<T>(task: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENT) {
    await new Promise<void>((resolve) => pending.push(resolve))
  }
  active++
  try {
    return await task()
  } finally {
    active--
    pending.shift()?.()
  }
}

async function downloadVideo(url: string, file: string): Promise<void> {
  const result = await fetchBinary(url, undefined, process.env.XHS_COOKIE)
  if (!result) throw new NoteError('动图源视频获取失败，请稍后重试')
  await writeFile(file, result.data)
}

export async function createGif(target: string, options: GifOptions): Promise<Buffer> {
  if (!isAllowedImageUrl(target)) throw new NoteError('包含无效的视频地址')

  const key = cacheKey(target, options)
  const cached = memory.get(key)
  if (cached) return cached

  const output = join(CACHE_DIR, `${key}.gif`)
  await mkdir(CACHE_DIR, { recursive: true })

  try {
    const onDisk = await readFile(output)
    remember(key, onDisk)
    return onDisk
  } catch {
    // 没有磁盘缓存，继续转码
  }

  await withSlot(async () => {
    const input = join(CACHE_DIR, `${key}.mp4`)
    const palette = join(CACHE_DIR, `${key}.png`)
    const filter = `fps=${options.fps},scale=${options.width}:-2:flags=lanczos`
    try {
      await downloadVideo(target, input)
      // 先生成调色板再合成，画质和体积都明显优于单步转换
      await runFfmpeg([
        '-t',
        String(options.seconds),
        '-i',
        input,
        '-vf',
        `${filter},palettegen=stats_mode=diff`,
        '-frames:v',
        '1',
        palette,
      ])
      await runFfmpeg([
        '-t',
        String(options.seconds),
        '-i',
        input,
        '-i',
        palette,
        '-lavfi',
        `${filter}[frames];[frames][1:v]paletteuse=dither=bayer:bayer_scale=3`,
        '-loop',
        '0',
        output,
      ])
    } catch (error) {
      if (error instanceof NoteError) throw error
      throw new NoteError(
        error instanceof Error && error.message.includes('超时')
          ? '动图生成超时，请稍后重试'
          : '动图生成失败，可改为下载原视频',
      )
    } finally {
      await rm(input, { force: true })
      await rm(palette, { force: true })
    }
  })

  const data = await readFile(output)
  remember(key, data)
  return data
}
