import { defineNuxtConfig } from 'nuxt/config'

// 首屏渲染前恢复主题，避免深色模式下闪白
const themeInit = `(() => {
  try {
    const saved = localStorage.getItem('theme')
    const dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches
    if (dark) {
      document.documentElement.dataset.theme = 'dark'
      const meta = document.querySelector('meta[name="theme-color"]')
      if (meta) meta.setAttribute('content', '#101013')
    }
  } catch (error) {}
})()`

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  css: ['~/assets/css/styles.css'],
  routeRules: {
    '/': { redirect: '/xhs' },
  },
  app: {
    head: {
      htmlAttrs: { lang: 'zh-CN' },
      title: '笔记图片提取',
      meta: [{ name: 'theme-color', content: '#f7f7f8' }],
      link: [
        {
          rel: 'icon',
          href: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%23ff2442'/%3E%3Ctext x='16' y='23' font-size='18' font-family='sans-serif' font-weight='700' fill='white' text-anchor='middle'%3E红%3C/text%3E%3C/svg%3E",
        },
      ],
      script: [{ innerHTML: themeInit, tagPosition: 'head' }],
    },
  },
})
