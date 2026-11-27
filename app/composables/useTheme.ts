import { computed, ref } from 'vue'

const dark = ref(false)

function syncThemeColor(): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta) meta.content = dark.value ? '#101013' : '#f7f7f8'
}

export function useTheme() {
  const label = computed(() => (dark.value ? '切换到浅色模式' : '切换到深色模式'))

  function toggleTheme(): void {
    dark.value = !dark.value
    if (dark.value) {
      document.documentElement.dataset.theme = 'dark'
    } else {
      document.documentElement.removeAttribute('data-theme')
    }
    try {
      localStorage.setItem('theme', dark.value ? 'dark' : 'light')
    } catch {
      // 忽略隐私模式下不可用的存储
    }
    syncThemeColor()
  }

  return { dark, label, toggleTheme }
}

/** 客户端挂载后与首屏内联脚本设置的主题保持一致 */
export function initThemeMeta(): void {
  dark.value = document.documentElement.dataset.theme === 'dark'
  syncThemeColor()
}
