<script setup lang="ts">
import { computed, ref, watch, watchEffect } from 'vue'
import { showToast } from '~/composables/useToast'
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
  if (total.value > 0) parts.push(`${total.value} 张图片`)
  if (props.note.type === 'video' && total.value > 0) parts.push('视频笔记 · 仅封面')
  return parts.join(' · ')
})

/** 标题 + 正文，拼接成可直接粘贴的笔记文案 */
const copyValue = computed(() => {
  return [props.note.title?.trim(), props.note.desc?.trim()].filter(Boolean).join('\n\n')
})

const canExpand = computed(() => copyValue.value.length > 180)

const expanded = ref(false)
const copied = ref(false)
const copyBodyEl = ref<HTMLParagraphElement | null>(null)
let copyTimer = 0

watch(
  () => props.note.noteId,
  () => {
    expanded.value = false
    copied.value = false
  },
)

/** 兜底复制：不依赖安全上下文的 Clipboard API，兼容手机端 http 访问与各类内置浏览器 */
function legacyCopy(text: string): boolean {
  const holder = document.createElement('div')
  holder.textContent = text
  holder.setAttribute('contenteditable', 'true')
  holder.style.cssText =
    'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;overflow:hidden;pointer-events:none;'
  document.body.append(holder)

  const selection = window.getSelection()
  const previous = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null
  const range = document.createRange()
  range.selectNodeContents(holder)
  selection?.removeAllRanges()
  selection?.addRange(range)

  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }

  selection?.removeAllRanges()
  if (previous) selection?.addRange(previous)
  holder.remove()
  return ok
}

/** 自动复制失败时，直接选中文案，让用户用系统菜单复制 */
function selectCopyText(): void {
  const el = copyBodyEl.value
  if (!el) return
  const selection = window.getSelection()
  const range = document.createRange()
  range.selectNodeContents(el)
  selection?.removeAllRanges()
  selection?.addRange(range)
  el.scrollIntoView({ block: 'center' })
}

async function copyNoteText(): Promise<void> {
  const text = copyValue.value
  if (!text) return

  let ok = false
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      ok = true
    } catch {
      ok = false
    }
  }
  if (!ok) ok = legacyCopy(text)

  if (ok) {
    showToast('文案已复制')
    copied.value = true
    window.clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => {
      copied.value = false
    }, 1800)
    return
  }

  expanded.value = true
  selectCopyText()
  showToast('已全选文案，可长按或使用系统菜单复制')
}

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
      <div v-if="total > 0" class="toolbar">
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
    <section v-if="copyValue" class="note-copy">
      <div class="copy-head">
        <span class="copy-label">笔记文案</span>
        <div class="copy-actions">
          <button
            v-if="canExpand"
            class="btn-secondary btn-sm"
            type="button"
            @click="expanded = !expanded"
          >
            {{ expanded ? '收起' : '展开全文' }}
          </button>
          <button class="btn-primary btn-sm" type="button" @click="copyNoteText">
            {{ copied ? '已复制' : '复制文案' }}
          </button>
        </div>
      </div>
      <p ref="copyBodyEl" class="copy-body" :class="{ expanded }">{{ copyValue }}</p>
    </section>
    <div v-if="total > 0" class="grid">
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
    <p v-else class="empty-images">该笔记没有可下载的图片，可直接使用上方文案</p>
  </section>
</template>
