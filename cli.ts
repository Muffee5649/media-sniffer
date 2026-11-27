#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import {
  NoteError,
  buildImageHeaders,
  detectExt,
  extractNoteId,
  extractShareUrl,
  fetchNote,
  resolveShareUrl,
  sanitizeName,
  type NoteImage,
} from './server/utils/core.js'

/**
 * 小红书笔记图片提取 CLI
 * 用法: npm run cli -- <分享链接> [--out <目录>] [--json] [--dry-run] [--cookie <cookie>]
 */

const CONCURRENCY = 4

interface Options {
  url: string
  out: string
  json: boolean
  dryRun: boolean
  cookie?: string
}

function parseArgs(argv: string[]): Options {
  const opts: Options = {
    url: '',
    out: 'downloads',
    json: false,
    dryRun: false,
    cookie: process.env.XHS_COOKIE,
  }

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!
    switch (arg) {
      case '-h':
      case '--help':
        printHelp()
        process.exit(0)
      case '--out':
        opts.out = argv[++i] ?? opts.out
        break
      case '--json':
        opts.json = true
        break
      case '--dry-run':
        opts.dryRun = true
        break
      case '--cookie':
        opts.cookie = argv[++i]
        break
      default:
        if (arg.startsWith('-')) throw new NoteError(`未知参数: ${arg}`)
        if (!opts.url) opts.url = arg
    }
  }

  if (!opts.url) {
    printHelp()
    process.exit(1)
  }
  return opts
}

function printHelp(): void {
  console.log(`从分享链接提取笔记图片

用法:
  npm run cli -- <链接或分享文案> [选项]

选项:
  --out <目录>      图片保存目录 (默认 ./downloads)
  --json            额外输出笔记元信息 JSON
  --dry-run         只解析链接和图片地址，不下载
  --cookie <cookie> 可选，浏览器登录后的 Cookie (也可用环境变量 XHS_COOKIE)

示例:
  npm run cli -- "https://xhslink.cn/o/550Lng3OQV4"
  npm run cli -- "分享文案 https://www.xiaohongshu.com/discovery/item/xxx?xsec_token=..." --out ./pics
`)
}

async function downloadOne(
  image: NoteImage,
  index: number,
  dir: string,
  cookie?: string,
): Promise<string> {
  let res: Response | null = null
  let usedUrl = image.url
  for (const candidate of [image.url, image.fallbackUrl].filter(Boolean) as string[]) {
    const result = await fetch(candidate, { headers: buildImageHeaders(cookie) })
    if (result.ok) {
      res = result
      usedUrl = candidate
      break
    }
    await result.body?.cancel()
  }
  if (!res) throw new Error('图片下载失败')

  let buffer = Buffer.from(await res.arrayBuffer())
  let contentType = res.headers.get('content-type')
  let finalUrl = usedUrl

  // HEIC/HEIF 原图无法直接查看，改用 CDN 的 JPEG 转换版本
  if (/heic|heif/i.test(contentType ?? '') && !usedUrl.includes('imageView2')) {
    const jpgUrl = `${usedUrl}?imageView2/2/format/jpg`
    const converted = await fetch(jpgUrl, { headers: buildImageHeaders(cookie) })
    if (converted.ok) {
      buffer = Buffer.from(await converted.arrayBuffer())
      contentType = converted.headers.get('content-type')
      finalUrl = jpgUrl
    }
  }

  const ext = detectExt(contentType, finalUrl)
  const filePath = join(dir, `image_${String(index + 1).padStart(2, '0')}.${ext}`)
  await writeFile(filePath, buffer)

  if (image.livePhotoUrl) {
    const video = await fetch(image.livePhotoUrl, { headers: buildImageHeaders(cookie) })
    if (video.ok) {
      await writeFile(
        join(dir, `image_${String(index + 1).padStart(2, '0')}_live.mp4`),
        Buffer.from(await video.arrayBuffer()),
      )
    }
  }

  return filePath
}

async function downloadAll(images: NoteImage[], dir: string, cookie?: string): Promise<string[]> {
  await mkdir(dir, { recursive: true })
  const results: string[] = new Array(images.length)
  let cursor = 0

  async function worker(): Promise<void> {
    while (cursor < images.length) {
      const index = cursor++
      const image = images[index]!
      results[index] = await downloadOne(image, index, dir, cookie)
      console.log(`  ✓ [${index + 1}/${images.length}] ${basename(results[index]!)}`)
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, images.length) }, worker))
  return results
}

async function main(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2))

  console.log(`→ 解析链接: ${opts.url}`)
  const shareUrl = extractShareUrl(opts.url) ?? opts.url
  const noteUrl = await resolveShareUrl(shareUrl, opts.cookie)
  const noteId = extractNoteId(noteUrl)
  console.log(`→ 笔记 ID: ${noteId}`)

  const meta = await fetchNote(noteUrl, noteId, opts.cookie)
  console.log(`→ 标题: ${meta.title || '(无标题)'}`)
  if (meta.author) console.log(`→ 作者: ${meta.author}`)
  if (meta.type === 'video') console.log('→ 类型: 视频笔记（仅提取封面图）')
  console.log(`→ 图片数量: ${meta.images.length}`)

  if (opts.json) console.log(JSON.stringify(meta, null, 2))

  if (meta.images.length === 0) {
    throw new NoteError('该笔记没有可提取的图片')
  }
  if (opts.dryRun) {
    for (const [i, image] of meta.images.entries()) {
      console.log(`  ${i + 1}. ${image.url}`)
    }
    return
  }

  const dir = resolve(opts.out, sanitizeName(meta.title, meta.noteId))
  console.log(`→ 保存目录: ${dir}`)
  const files = await downloadAll(meta.images, dir, opts.cookie)
  console.log(`\n完成，共保存 ${files.length} 张图片到 ${dir}`)
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error)
  console.error(`\n✗ ${message}`)
  process.exitCode = 1
})
