<script setup lang="ts">
import { ref, watch } from 'vue'

import ProductPlaceholder from './ProductPlaceholder.vue'

/**
 * A product's photo, small and quiet beside its name, for telling products apart at a glance. A
 * product without one, or whose photo fails to load, shows the placeholder drawing in the same tile
 * (owner, 2026-12-12), so names line up and nothing looks broken; a new photo is tried again.
 * Decorative: the name beside it says what it is.
 */
const { src, size = 'md' } = defineProps<{ src?: string; size?: 'sm' | 'md' | 'lg' | 'xl' }>()
const failed = ref(false)
watch(
  () => src,
  () => (failed.value = false),
)
</script>

<template>
  <span class="block shrink-0 overflow-hidden rounded-md bg-well ring-1 ring-line" :class="{ sm: 'size-9', md: 'size-10', lg: 'size-11 rounded-lg', xl: 'size-12 rounded-lg' }[size]" aria-hidden="true">
    <img v-if="src?.trim() && !failed" :src="src" alt="" width="48" height="48" loading="lazy" decoding="async" class="size-full object-cover" @error="failed = true" />
    <ProductPlaceholder v-else scale="thumb" />
  </span>
</template>
