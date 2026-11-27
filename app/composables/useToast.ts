import { readonly, ref } from 'vue'

interface ToastState {
  id: number
  text: string
}

const toast = ref<ToastState | null>(null)
let timer = 0

/** 全局提示，3.6 秒后自动消失 */
export function showToast(text: string): void {
  toast.value = { id: Date.now(), text }
  window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    toast.value = null
  }, 3600)
}

export function useToast() {
  return { toast: readonly(toast) }
}
