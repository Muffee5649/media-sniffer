<script setup lang="ts">
import { computed, ref } from 'vue'
import { proxyImage } from '~/api/note'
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

const src = computed(() => {
  const image = props.image
  if (failed.value) return proxyImage(image.url, image.fallbackUrl)
  return proxyImage(image.thumbUrl || image.url, image.url)
})

function onError(): void {
  if (failed.value || props.image.thumbUrl === props.image.url) return
  failed.value = true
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
    @click="emit('open', index)"
    @keydown.enter="emit('open', index)"
  >
    <img
      :src="src"
      :alt="`第 ${index + 1} 张图片`"
      loading="lazy"
      @error="onError"
    />
    <label class="pick" title="选择这张图片" @click.stop>
      <input
        type="checkbox"
        :checked="selected"
        @change="emit('toggle', index)"
      />
      <span class="box"></span>
    </label>
    <span class="idx">{{ index + 1 }}</span>
    <span v-if="image.livePhotoUrl" class="live">实况</span>
  </figure>
</template>
