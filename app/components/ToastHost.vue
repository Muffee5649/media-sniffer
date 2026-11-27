<script setup lang="ts">
import { useToast } from '~/composables/useToast'

const { toast } = useToast()
</script>

<template>
  <div v-if="toast" :key="toast.id" class="toast">{{ toast.text }}</div>
</template>
