<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  busy: boolean
}>()

const emit = defineEmits<{
  submit: []
}>()

const text = defineModel<string>({ required: true })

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
</script>

<template>
  <section class="panel">
    <textarea
      v-model="text"
      rows="3"
      spellcheck="false"
      placeholder="粘贴分享内容，例如：&#10;练习 前几日的练习 https://xhslink.cn/o/xxxxxxx 先复制这段即可。"
      @keydown="onKeydown"
    ></textarea>
    <div class="panel-foot">
      <span class="tip">{{ tip }}</span>
      <button class="btn-primary" type="button" :disabled="busy" @click="submit">
        <span v-if="busy" class="spinner"></span>
        <span>{{ busy ? '解析中…' : '解析图片' }}</span>
      </button>
    </div>
  </section>
</template>
