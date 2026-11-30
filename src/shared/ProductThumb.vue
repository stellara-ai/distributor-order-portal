<script setup lang="ts">
import { ref, watch } from 'vue'

/**
 * A product's photo, small and quiet beside its name, for telling products apart at a glance. A
 * product without one keeps the same soft tile, so names line up; a photo that fails to load leaves
 * the tile, never a broken image. Decorative: the name beside it says what it is.
 */
const { src, size = 'md' } = defineProps<{ src?: string; size?: 'sm' | 'md' }>()
const failed = ref(false)
watch(
  () => src,
  () => (failed.value = false),
)
</script>

<template>
  <span class="block shrink-0 overflow-hidden rounded-md bg-well ring-1 ring-line" :class="size === 'sm' ? 'size-9' : 'size-10'" aria-hidden="true">
    <img v-if="src && !failed" :src="src" alt="" width="40" height="40" loading="lazy" decoding="async" class="size-full object-cover" @error="failed = true" />
  </span>
</template>
