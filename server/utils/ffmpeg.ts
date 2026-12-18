import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const BINARY_NAME = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'

/**
 * 直接按路径查找二进制，不做模块导入：ffmpeg-static 依赖 __dirname，
 * 交给打包器处理反而会在产物里失效，这里改为运行时探测。
 */
function resolveBinary(): string | null {
  const candidates = [
    process.env.FFMPEG_PATH,
    join(process.cwd(), 'node_modules', 'ffmpeg-static', BINARY_NAME),
    join(process.cwd(), 'server', 'node_modules', 'ffmpeg-static', BINARY_NAME),
  ]
  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) return candidate
  }
  return null
}

let resolved: string | null | undefined

export function ffmpegBinary(): string | null {
  if (resolved === undefined) resolved = resolveBinary()
  return resolved
}

/** 未安装 ffmpeg 时动图相关能力需要降级，而不是直接报错 */
export function hasFfmpeg(): boolean {
  return ffmpegBinary() !== null
}

export function runFfmpeg(args: string[], timeoutMs = 45_000): Promise<void> {
  const binary = ffmpegBinary()
  if (!binary) return Promise.reject(new Error('服务端未配置 ffmpeg'))

  return new Promise((resolve, reject) => {
    const child = spawn(binary, ['-hide_banner', '-loglevel', 'error', '-y', ...args], {
      stdio: ['ignore', 'ignore', 'pipe'],
    })

    let stderr = ''
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error('ffmpeg 执行超时'))
    }, timeoutMs)

    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', (chunk: string) => {
      if (stderr.length < 4000) stderr += chunk
    })

    child.once('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.once('close', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve()
      else reject(new Error(stderr.trim() || `ffmpeg 退出码 ${code}`))
    })
  })
}
