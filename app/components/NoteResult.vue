<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import type { NoteMeta } from '~/types/note'

const props = defineProps<{
  note: NoteMeta
  selected: Set<number>
  directBusy: boolean
  zipBusy: boolean
}>()

const emit = defineEmits<{
  toggle: [index: number]
  toggleAll: [checked: boolean]
  open: [index: number]
  direct: []
  zip: []
}>()

const includeLive = defineModel<boolean>('includeLive', { default: false })

const selectAllEl = ref<HTMLInputElement | null>(null)

const total = computed(() => props.note.images.length)
const selectedCount = computed(() => props.selected.size)
const allSelected = computed(() => total.value > 0 && selectedCount.value === total.value)
const partiallySelected = computed(
  () => selectedCount.value > 0 && selectedCount.value < total.value,
)
const hasLive = computed(() => props.note.images.some((image) => image.livePhotoUrl))
const disabled = computed(() => selectedCount.value === 0 || props.directBusy || props.zipBusy)

const metaText = computed(() => {
  const parts: string[] = []
  if (props.note.author) parts.push(props.note.author)
  parts.push(`${total.value} 张图片`)
  if (props.note.type === 'video') parts.push('视频笔记 · 仅封面')
  return parts.join(' · ')
})

const directLabel = computed(() =>
  props.directBusy
    ? '下载中…'
    : `直接下载${selectedCount.value > 0 ? ` (${selectedCount.value})` : ''}`,
)

const zipLabel = computed(() =>
  props.zipBusy
    ? '打包中…'
    : `打包下载${selectedCount.value > 0 ? ` (${selectedCount.value})` : ''}`,
)

watchEffect(() => {
  if (selectAllEl.value) selectAllEl.value.indeterminate = partiallySelected.value
})

function onToggleAll(event: Event): void {
  emit('toggleAll', (event.target as HTMLInputElement).checked)
}
</script>

<template>
  <section class="result">
    <div class="note-head">
      <div class="note-text">
        <h2>{{ note.title || '未命名笔记' }}</h2>
        <p>{{ metaText }}</p>
      </div>
      <div class="toolbar">
        <label class="switch">
          <input
            ref="selectAllEl"
            type="checkbox"
            :checked="allSelected"
            @change="onToggleAll"
          />
          <span>全选</span>
        </label>
        <label v-if="hasLive" class="switch live-switch">
          <input v-model="includeLive" type="checkbox" />
          <span>实况视频</span>
        </label>
        <span class="count">已选 {{ selectedCount }} 张</span>
        <div class="download-actions">
          <button
            class="btn-secondary btn-sm"
            type="button"
            :disabled="disabled"
            @click="emit('direct')"
          >
            {{ directLabel }}
          </button>
          <button
            class="btn-primary btn-sm"
            type="button"
            :disabled="disabled"
            @click="emit('zip')"
          >
            {{ zipLabel }}
          </button>
        </div>
      </div>
    </div>
    <div class="grid">
      <ImageCard
        v-for="(image, index) in note.images"
        :key="`${image.url}-${index}`"
        :image="image"
        :index="index"
        :selected="selected.has(index)"
        @toggle="emit('toggle', $event)"
        @open="emit('open', $event)"
      />
    </div>
  </section>
</template>
