<script setup lang="ts">
import type { BarMark } from './brand'

/**
 * The business leading the bar on a desk: its wordmark in place of its name, else its app icon, else
 * its name in words. Below a desk's width the bar has no room for an image, so the name stays where
 * a bar shows it. Nothing until its brand has loaded.
 */
const props = defineProps<{ name: string | undefined; mark?: BarMark }>()
const image = () => props.mark?.wordmark ?? props.mark?.icon
</script>

<template>
  <div v-if="name" class="flex min-w-0 items-center">
    <img v-if="image()" :src="image()" :alt="name" class="hidden object-contain object-left desk:block" :class="mark?.wordmark ? 'h-8 w-auto max-w-44' : 'size-8 rounded-lg'" />
    <p class="truncate text-lg leading-none font-bold" :class="image() ? 'desk:hidden' : ''">{{ name }}</p>
  </div>
</template>
