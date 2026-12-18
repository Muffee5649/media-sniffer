<script setup lang="ts">
import { computed, ref } from 'vue'
import { proxyImage, proxyVideo } from '~/api/note'
import type { NoteImage } from '~/types/note'

const props = defineProps<{
  image: NoteImage
  index: number
  selected: boolean
}>()

const emit = defineEmits<{
  toggle: [index: number]
  open: [index: number]
}>()

const failed = ref(false)
const playing = ref(false)

const src = computed(() => {
  const image = props.image
  if (failed.value) return proxyImage(image.url, image.fallbackUrl)
  return proxyImage(image.thumbUrl || image.url, image.url)
})

const videoSrc = computed(() =>
  props.image.livePhotoUrl ? proxyVideo(props.image.livePhotoUrl) : '',
)

function onError(): void {
  if (failed.value || props.image.thumbUrl === props.image.url) return
  failed.value = true
}

function open(): void {
  playing.value = false
  emit('open', props.index)
}

function toggleLive(): void {
  if (playing.value) {
    playing.value = false
    return
  }
  // iOS 不支持震动，静默跳过；两端都用图标旋转作为播放反馈
  if ('vibrate' in navigator) navigator.vibrate(12)
  playing.value = true
}
</script>

<template>
  <figure
    class="card"
    :class="{ selected }"
    :style="{ '--i': index }"
    tabindex="0"
    role="button"
    :aria-label="`预览第 ${index + 1} 张图片`"
    @click="open"
    @keydown.enter="open"
  >
    <img
      :src="src"
      :alt="`第 ${index + 1} 张图片`"
      loading="lazy"
      @error="onError"
    />
    <video
      v-if="playing && videoSrc"
      class="card-live"
      :src="videoSrc"
      autoplay
      muted
      playsinline
      @ended="playing = false"
      @error="playing = false"
    ></video>
    <label class="pick" title="选择这张图片" @click.stop>
      <input
        type="checkbox"
        :checked="selected"
        @change="emit('toggle', index)"
      />
      <span class="box"></span>
    </label>
    <span class="idx">{{ index + 1 }}</span>
    <button
      v-if="image.livePhotoUrl"
      class="live live-btn"
      :class="{ playing }"
      type="button"
      :aria-label="playing ? '停止播放实况' : '播放实况'"
      @click.stop="toggleLive"
    >
      <LiveIcon />
    </button>
  </figure>
</template>
