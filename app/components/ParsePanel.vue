<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { showToast } from '~/composables/useToast'

const props = defineProps<{
  busy: boolean
}>()

const emit = defineEmits<{
  submit: []
}>()

const text = defineModel<string>({ required: true })

const textareaRef = ref<HTMLTextAreaElement | null>(null)
const pasteBusy = ref(false)

const tip = computed(() =>
  props.busy ? '正在解析笔记，请稍候…' : '链接前后的多余文字会被自动忽略',
)

function submit(): void {
  if (props.busy) return
  emit('submit')
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault()
    submit()
  }
}

/** 粘贴时整体覆盖输入框原有内容，旧文案直接丢弃 */
function replaceText(content: string): void {
  // 先直接同步 DOM，再更新状态，避免异步渲染期间旧内容还留在输入框里
  const el = textareaRef.value
  if (el) el.value = content
  text.value = content
  nextTick(() => {
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  })
}

/** 长按输入框手动粘贴时同样整体覆盖，不保留任何旧内容 */
function onPaste(event: ClipboardEvent): void {
  const content = event.clipboardData?.getData('text') ?? ''
  if (!content.trim()) return
  event.preventDefault()
  replaceText(content)
}

async function pasteFromClipboard(): Promise<void> {
  if (pasteBusy.value) return

  // iOS 需要用户手势内直接调用，且仅在安全上下文可用
  if (!window.isSecureContext || !navigator.clipboard?.readText) {
    textareaRef.value?.focus()
    showToast('当前环境不支持一键粘贴，请长按输入框手动粘贴')
    return
  }

  pasteBusy.value = true
  try {
    const copied = await navigator.clipboard.readText()
    if (!copied.trim()) {
      showToast('剪切板里没有可粘贴的内容')
      return
    }
    replaceText(copied)
  } catch {
    // 用户拒绝授权或浏览器限制时，退化为手动粘贴
    textareaRef.value?.focus()
    showToast('无法读取剪切板，请长按输入框手动粘贴')
  } finally {
    pasteBusy.value = false
  }
}
</script>

<template>
  <section class="panel">
    <div class="panel-field">
      <button
        class="paste-tag"
        type="button"
        aria-label="粘贴剪切板内容"
        :disabled="pasteBusy"
        @click="pasteFromClipboard"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M0 0h24v24H0z" fill="none" />
          <path
            fill="currentColor"
            d="M20 10h-2V5c0-1.1-.9-2-2-2h-2c0-.55-.45-1-1-1H7c-.55 0-1 .45-1 1H4c-1.1 0-2 .9-2 2v11c0 1.1.9 2 2 2h6v2c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2v-8c0-1.1-.9-2-2-2m-10 2v4H4V5h2v2h8V5h2v5h-4c-1.1 0-2 .9-2 2m10 8h-8v-8h8z"
          />
        </svg>
        <span class="paste-label">{{ pasteBusy ? '读取中' : '粘贴' }}</span>
      </button>
      <textarea
        ref="textareaRef"
        v-model="text"
        rows="3"
        spellcheck="false"
        placeholder="粘贴分享内容，例如：&#10;练习 前几日的练习 https://xhslink.cn/o/xxxxxxx 先复制这段即可。"
        @keydown="onKeydown"
        @paste="onPaste"
      ></textarea>
    </div>
    <div class="panel-foot">
      <span class="tip">{{ tip }}</span>
      <button class="btn-primary" type="button" :disabled="busy" @click="submit">
        <span v-if="busy" class="spinner"></span>
        <span>{{ busy ? '解析中…' : '解析图片' }}</span>
      </button>
    </div>
  </section>
</template>
