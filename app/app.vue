<script setup lang="ts">
import { onMounted } from 'vue'
import { initThemeMeta } from '~/composables/useTheme'

onMounted(() => {
  initThemeMeta()
})
</script>

<template>
  <NuxtPage />
  <ToastHost />
</template>
