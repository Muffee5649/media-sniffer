<script setup lang="ts">
import { computed, ref } from 'vue'
import { downloadHref, parseNote, requestZip } from '~/api/note'
import { showToast } from '~/composables/useToast'
import type { NoteMeta } from '~/types/note'

const inputText = ref('')
const busy = ref(false)
const note = ref<NoteMeta | null>(null)
const selected = ref<Set<number>>(new Set())
const includeLive = ref(false)
const directBusy = ref(false)
const zipBusy = ref(false)
const lightboxIndex = ref<number | null>(null)

const selectedIndexes = computed(() => [...selected.value].sort((a, b) => a - b))

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function triggerDownload(href: string): void {
  const link = document.createElement('a')
  link.href = href
  link.rel = 'noopener'
  document.body.append(link)
  link.click()
  link.remove()
}

async function handleParse(): Promise<void> {
  if (busy.value) return
  const text = inputText.value.trim()
  if (!text) {
    showToast('请先粘贴笔记链接或分享文案')
    return
  }

  busy.value = true
  try {
    const data = await parseNote(text)
    note.value = data
    selected.value = new Set(data.images.map((_, index) => index))
    includeLive.value = data.images.some((image) => image.livePhotoUrl)
    showToast(
      data.images.length > 0
        ? `解析成功，共 ${data.images.length} 张图片`
        : '解析成功，该笔记没有图片，可直接复制文案',
    )
  } catch (error) {
    showToast(error instanceof Error ? error.message : '解析失败，请稍后重试')
  } finally {
    busy.value = false
  }
}

function toggle(index: number): void {
  const next = new Set(selected.value)
  if (next.has(index)) {
    next.delete(index)
  } else {
    next.add(index)
  }
  selected.value = next
}

function toggleAll(checked: boolean): void {
  if (!note.value) return
  selected.value = new Set(checked ? note.value.images.map((_, index) => index) : [])
}

async function downloadDirect(): Promise<void> {
  const current = note.value
  if (!current || directBusy.value) return

  const indexes = selectedIndexes.value
  if (indexes.length === 0) return

  directBusy.value = true
  try {
    for (const [seq, index] of indexes.entries()) {
      const image = current.images[index]
      if (!image) continue
      const serial = String(index + 1).padStart(2, '0')
      triggerDownload(downloadHref(image.url, image.fallbackUrl, `image_${serial}.jpg`))
      if (includeLive.value && image.livePhotoUrl) {
        await delay(300)
        triggerDownload(downloadHref(image.livePhotoUrl, undefined, `image_${serial}_live.mp4`))
      }
      if (seq < indexes.length - 1) await delay(350)
    }

    const liveCount = includeLive.value
      ? indexes.filter((index) => current.images[index]?.livePhotoUrl).length
      : 0
    showToast(
      indexes.length > 1
        ? `已发起 ${indexes.length + liveCount} 个下载，浏览器可能询问是否允许多文件下载`
        : '已开始下载',
    )
  } finally {
    directBusy.value = false
  }
}

async function downloadZip(): Promise<void> {
  const current = note.value
  if (!current || zipBusy.value || selected.value.size === 0) return

  const indexes = selectedIndexes.value
  const urls = indexes.map((index) => current.images[index]!.url)
  const fallbacks = indexes.map((index) => current.images[index]?.fallbackUrl ?? '')
  const liveUrls = indexes.map((index) =>
    includeLive.value ? (current.images[index]?.livePhotoUrl ?? '') : '',
  )

  zipBusy.value = true
  try {
    const blob = await requestZip({ urls, fallbacks, liveUrls, title: current.title })
    const objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = `${(current.title || 'xiaohongshu').slice(0, 40)}.zip`
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 5000)

    const liveCount = liveUrls.filter(Boolean).length
    showToast(
      liveCount > 0
        ? `已打包 ${urls.length} 张图片和 ${liveCount} 个实况视频`
        : `已打包 ${urls.length} 张图片`,
    )
  } catch (error) {
    showToast(error instanceof Error ? error.message : '下载失败，请稍后重试')
  } finally {
    zipBusy.value = false
  }
}

function openLightbox(index: number): void {
  if (!note.value) return
  lightboxIndex.value = index
}

function stepLightbox(delta: number): void {
  if (!note.value || lightboxIndex.value === null) return
  const total = note.value.images.length
  lightboxIndex.value = (lightboxIndex.value + delta + total) % total
}
</script>

<template>
  <AppHeader />

  <main>
    <section class="hero">
      <h1>把笔记里的图片<br /><em>一键取下来</em></h1>
      <p>支持短链、笔记链接和整段分享文案，自动提取笔记文案与全部原图，手机端也能一键复制文字。</p>
    </section>

    <ParsePanel v-model="inputText" :busy="busy" @submit="handleParse" />

    <NoteResult
      v-if="note"
      v-model:include-live="includeLive"
      :note="note"
      :selected="selected"
      :direct-busy="directBusy"
      :zip-busy="zipBusy"
      @toggle="toggle"
      @toggle-all="toggleAll"
      @open="openLightbox"
      @direct="downloadDirect"
      @zip="downloadZip"
    />

    <section v-else class="placeholder">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <path d="M21 15l-5-5L5 21" />
      </svg>
      <p>解析结果会显示在这里</p>
      <span>点击任意图片可以放大查看</span>
    </section>
  </main>

  <footer>由作者独立开发 · 仅用于个人学习，请尊重原作者版权</footer>

  <ImageLightbox
    v-if="note && lightboxIndex !== null"
    :images="note.images"
    :index="lightboxIndex"
    @close="lightboxIndex = null"
    @step="stepLightbox"
  />
</template>
