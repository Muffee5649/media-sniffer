<script setup lang="ts">
import { useTheme } from '~/composables/useTheme'

const { label, toggleTheme } = useTheme()
</script>

<template>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand">
        <span class="logo">红</span>
        <div class="brand-text">
          <strong>笔记图片提取</strong>
          <span>粘贴分享链接，取回文案与原图</span>
        </div>
      </div>
      <div class="topbar-actions">
        <button
          class="theme-toggle"
          type="button"
          :aria-label="label"
          :title="label"
          @click="toggleTheme"
        >
          <svg
            class="i-moon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
          </svg>
          <svg
            class="i-sun"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="4" />
            <path
              d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
            />
          </svg>
        </button>
        <a class="ghost-link" href="https://www.xiaohongshu.com" target="_blank" rel="noreferrer">
          访问原站
        </a>
      </div>
    </div>
  </header>
</template>
