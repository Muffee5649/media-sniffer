<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { downloadHref, proxyImage } from '~/api/note'
import type { NoteImage } from '~/types/note'

const props = defineProps<{
  images: NoteImage[]
  index: number
}>()

const emit = defineEmits<{
  close: []
  step: [delta: number]
}>()

const image = computed(() => props.images[props.index])
const displaySrc = computed(() =>
  image.value
    ? proxyImage(image.value.displayUrl ?? image.value.url, image.value.fallbackUrl ?? image.value.url)
    : '',
)
const seq = computed(() => String(props.index + 1).padStart(2, '0'))
const imageHref = computed(() =>
  image.value ? downloadHref(image.value.url, image.value.fallbackUrl, `image_${seq.value}.jpg`) : '',
)
const liveHref = computed(() =>
  image.value?.livePhotoUrl
    ? downloadHref(image.value.livePhotoUrl, undefined, `image_${seq.value}_live.mp4`)
    : '',
)

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close')
  if (event.key === 'ArrowLeft') emit('step', -1)
  if (event.key === 'ArrowRight') emit('step', 1)
}

onMounted(() => {
  document.body.style.overflow = 'hidden'
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.body.style.overflow = ''
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="lightbox" @click.self="emit('close')">
    <button class="lb-close" type="button" aria-label="关闭" @click="emit('close')">×</button>
    <button class="lb-nav prev" type="button" aria-label="上一张" @click="emit('step', -1)">‹</button>
    <figure>
      <img :src="displaySrc" alt="预览图" />
      <figcaption>
        <span>{{ index + 1 }} / {{ images.length }}</span>
        <a :href="imageHref">下载这张</a>
        <a v-if="liveHref" :href="liveHref">下载实况视频</a>
      </figcaption>
      <p class="lb-hint">长按图片可保存到相册</p>
    </figure>
    <button class="lb-nav next" type="button" aria-label="下一张" @click="emit('step', 1)">›</button>
  </div>
</template>
