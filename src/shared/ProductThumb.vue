<script setup lang="ts">
import { ref, watch } from 'vue'

/**
 * A product's photo, small and quiet beside its name, for telling products apart at a glance. A
 * product without one keeps the same soft tile, so names line up; a photo that fails to load leaves
 * the tile, never a broken image. Decorative: the name beside it says what it is.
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
    <img v-if="src && !failed" :src="src" alt="" width="48" height="48" loading="lazy" decoding="async" class="size-full object-cover" @error="failed = true" />
  </span>
</template>
