<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { downloadHref, gifDownloadHref, gifHref, proxyImage, proxyVideo, videoDownloadHref } from '~/api/note'
import type { NoteImage } from '~/types/note'

const props = defineProps<{
  images: NoteImage[]
  index: number
}>()

const emit = defineEmits<{
  close: []
  step: [delta: number]
}>()

type SaveMode = 'image' | 'video' | 'gif'

const image = computed(() => props.images[props.index])
const displaySrc = computed(() =>
  image.value
    ? proxyImage(image.value.displayUrl ?? image.value.url, image.value.fallbackUrl ?? image.value.url)
    : '',
)
const seq = computed(() => String(props.index + 1).padStart(2, '0'))
const hasLive = computed(() => Boolean(image.value?.livePhotoUrl))
const videoSrc = computed(() => (image.value?.livePhotoUrl ? proxyVideo(image.value.livePhotoUrl) : ''))
const gifSrc = computed(() =>
  image.value?.livePhotoUrl
    ? gifHref(image.value.livePhotoUrl, { width: 480, fps: 12, seconds: 3 })
    : '',
)

const imageHref = computed(() =>
  image.value ? downloadHref(image.value.url, image.value.fallbackUrl, `image_${seq.value}.jpg`) : '',
)
const videoHref = computed(() =>
  image.value?.livePhotoUrl ? videoDownloadHref(image.value.livePhotoUrl, `image_${seq.value}`) : '',
)
const gifHrefValue = computed(() =>
  image.value?.livePhotoUrl
    ? gifDownloadHref(image.value.livePhotoUrl, `image_${seq.value}`, {
        width: 480,
        fps: 12,
        seconds: 3,
      })
    : '',
)

const mode = ref<SaveMode>('image')
const playing = ref(false)
const gifState = ref<'idle' | 'loading' | 'ready' | 'error'>('idle')
const isTouch = ref(false)
const liveVideoRef = ref<HTMLVideoElement | null>(null)

const hintText = computed(() => {
  if (!isTouch.value) return ''
  if (!hasLive.value) return '长按图片可保存到相册'
  if (mode.value === 'image') return '点击「实况」播放；长按图片可保存到相册'
  if (mode.value === 'video') return '长按视频或使用播放器菜单可保存'
  if (gifState.value === 'error') return '动图生成失败，可切换到视频或下载原视频'
  if (gifState.value !== 'ready') return '正在生成动图，完成后长按即可保存到相册'
  return '长按动图保存到相册；若相册里不动，可改用「下载动图」'
})

let probe: HTMLImageElement | null = null

function loadGif(): void {
  if (!gifSrc.value || gifState.value === 'loading' || gifState.value === 'ready') return
  gifState.value = 'loading'
  const img = new Image()
  probe = img
  img.onload = () => {
    if (probe === img) gifState.value = 'ready'
  }
  img.onerror = () => {
    if (probe === img) gifState.value = 'error'
  }
  img.src = gifSrc.value
}

function pauseLive(): void {
  playing.value = false
  liveVideoRef.value?.pause()
}

function setMode(next: SaveMode): void {
  if (mode.value === next) return
  pauseLive()
  mode.value = next
  if (next === 'gif') loadGif()
}

function reset(): void {
  pauseLive()
  mode.value = 'image'
  gifState.value = 'idle'
  probe = null
}

async function toggleLive(): Promise<void> {
  const el = liveVideoRef.value
  if (!el) return
  if (!el.paused) {
    el.pause()
    return
  }
  // iOS 不支持震动，静默跳过；两端都用图标旋转作为播放反馈
  if ('vibrate' in navigator) navigator.vibrate(12)
  try {
    // 视频已随灯箱打开就预加载，这里只需从 0 开始播放，避免点击后再等网络
    el.currentTime = 0
    await el.play()
  } catch {
    playing.value = false
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close')
  if (event.key === 'ArrowLeft') emit('step', -1)
  if (event.key === 'ArrowRight') emit('step', 1)
}

watch(() => props.index, reset)

onMounted(() => {
  document.body.style.overflow = 'hidden'
  window.addEventListener('keydown', onKeydown)
  isTouch.value = window.matchMedia('(hover: none) and (pointer: coarse)').matches
})

onBeforeUnmount(() => {
  document.body.style.overflow = ''
  window.removeEventListener('keydown', onKeydown)
  probe = null
})
</script>

<template>
  <div class="lightbox" @click.self="emit('close')">
    <button class="lb-close" type="button" aria-label="关闭" @click="emit('close')">×</button>
    <button class="lb-nav prev" type="button" aria-label="上一张" @click="emit('step', -1)">‹</button>
    <figure>
      <div class="lb-stage">
        <img :src="displaySrc" alt="预览图" />

        <template v-if="hasLive">
          <video
            ref="liveVideoRef"
            class="lb-live"
            :class="{ 'is-active': mode === 'image' && playing }"
            :src="videoSrc"
            preload="auto"
            muted
            playsinline
            @play="playing = true"
            @pause="playing = false"
            @ended="playing = false"
            @error="playing = false"
          ></video>
          <button
            v-if="mode === 'image'"
            class="lb-live-btn"
            :class="{ playing }"
            type="button"
            :aria-label="playing ? '停止播放实况' : '播放实况'"
            @click="toggleLive"
          >
            <LiveIcon />
            <span>LIVE</span>
          </button>

          <video
            v-else-if="mode === 'video'"
            class="lb-video"
            :src="videoSrc"
            controls
            playsinline
            preload="metadata"
          ></video>

          <img
            v-else-if="gifState === 'ready'"
            class="lb-gif"
            :src="gifSrc"
            alt="动图预览"
          />
          <span v-else class="lb-loading">
            {{ gifState === 'error' ? '动图生成失败' : '动图生成中…' }}
          </span>
        </template>
      </div>

      <figcaption>
        <span>{{ index + 1 }} / {{ images.length }}</span>
        <div v-if="hasLive" class="lb-modes">
          <button
            type="button"
            :class="{ active: mode === 'image' }"
            @click="setMode('image')"
          >
            图片
          </button>
          <button
            type="button"
            :class="{ active: mode === 'video' }"
            @click="setMode('video')"
          >
            视频
          </button>
          <button type="button" :class="{ active: mode === 'gif' }" @click="setMode('gif')">
            动图
          </button>
        </div>
        <a :href="imageHref">下载图片</a>
        <a v-if="hasLive" :href="videoHref">下载视频</a>
        <a v-if="hasLive" :href="gifHrefValue">下载动图</a>
      </figcaption>
      <p class="lb-hint">{{ hintText }}</p>
    </figure>
    <button class="lb-nav next" type="button" aria-label="下一张" @click="emit('step', 1)">›</button>
  </div>
</template>
