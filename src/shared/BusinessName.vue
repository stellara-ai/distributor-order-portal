<script setup lang="ts">
import type { BarMark } from './brand'

/**
 * The business leading the bar: its wordmark on a desk and its app icon on a phone, in place of its
 * name; the name in words where it has not uploaded that image. Nothing until its brand has loaded.
 */
defineProps<{ name: string | undefined; mark?: BarMark }>()
</script>

<template>
  <div v-if="name" class="flex min-w-0 items-center">
    <img v-if="mark?.icon" :src="mark.icon" :alt="name" class="size-8 shrink-0 rounded-lg" :class="mark.wordmark ? 'desk:hidden' : ''" />
    <img v-if="mark?.wordmark" :src="mark.wordmark" :alt="name" class="hidden h-8 w-auto max-w-44 object-contain object-left desk:block" />
    <p class="truncate text-lg leading-none font-bold" :class="[mark?.icon ? 'max-desk:hidden' : '', mark?.wordmark || mark?.icon ? 'desk:hidden' : '']">{{ name }}</p>
  </div>
</template>
