<script setup lang="ts">
import { computed } from 'vue'

import { glassOf } from '@core/brandStyle'

/**
 * A small piece of a screen with a panel over it, at the glass strength being chosen: the bottom bar
 * over rows that scroll under it, a sheet or a dialog over a dimmed screen. Colored shapes stand for
 * a quantity, a photo and a flag, since glass shows only over something with color. It follows the
 * person's appearance; high contrast and reduced transparency show it solid, as the panels are.
 */
const props = defineProps<{ panel: 'toolbar' | 'sheet' | 'dialog'; strength: number }>()

const style = computed(() => {
  const { opacity, blur } = glassOf(props.strength)
  return { '--preview-glass-set': `${Math.round(opacity * 1000) / 10}%`, '--preview-blur-set': `${blur}px` }
})
const rows = [
  { mark: 'bg-brand', line: 'w-28' },
  { mark: 'bg-problem-tint', line: 'w-20' },
  { mark: 'bg-brand', line: 'w-32' },
  { mark: 'bg-well', line: 'w-24' },
  { mark: 'bg-brand', line: 'w-16' },
]
</script>

<template>
  <div class="ui-glass-preview relative mt-3 h-32 overflow-hidden rounded-lg border border-line bg-ground" :style="style" aria-hidden="true">
    <div class="space-y-2 p-3">
      <div v-for="(row, index) in rows" :key="index" class="flex items-center gap-2.5 rounded-md bg-chosen p-1.5">
        <span class="size-6 shrink-0 rounded" :class="row.mark" />
        <span class="h-2 rounded-full bg-ink" :class="row.line" />
        <span class="ml-auto h-2 w-8 rounded-full bg-problem" />
      </div>
    </div>
    <div v-if="panel === 'toolbar'" class="ui-glass-bar absolute inset-x-0 bottom-0 flex h-11 items-center justify-around border-t border-line">
      <span v-for="tool in 5" :key="tool" class="size-4 rounded-full bg-current opacity-70" />
    </div>
    <template v-else>
      <div class="absolute inset-0 bg-scrim" />
      <div v-if="panel === 'sheet'" class="ui-glass-sheet absolute inset-x-0 bottom-0 h-16 rounded-t-xl shadow-float">
        <div class="mx-auto mt-1.5 h-1 w-8 rounded-full bg-tap" />
        <div class="mx-4 mt-3 h-2 w-24 rounded-full bg-ink" />
      </div>
      <div v-else class="ui-glass-sheet absolute inset-x-10 top-5 bottom-5 rounded-lg shadow-float">
        <div class="mx-4 mt-4 h-2 w-20 rounded-full bg-ink" />
        <div class="mx-4 mt-2.5 h-2 w-28 rounded-full bg-muted" />
      </div>
    </template>
  </div>
</template>
