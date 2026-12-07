<script setup lang="ts">
import { computed } from 'vue'

import type { GlassSurface, PanelGlass } from '@core/surfaces'

/**
 * A small piece of a screen with one glass surface over it, at the opacity and blur being chosen: the
 * bars at the bottom over rows that scroll under them, or a sheet, a side panel or a modal over a
 * dimmed screen. Colored shapes stand for a quantity, a photo and a flag, since glass shows only over
 * something with color. It follows the person's appearance; high contrast and reduced transparency
 * show it solid, as the panels are.
 */
const props = defineProps<{ surface: GlassSurface; glass: PanelGlass }>()

const style = computed(() => ({ '--preview-glass-set': `${props.glass.opacity}%`, '--preview-blur-set': `${props.glass.blur}px` }))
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
    <div class="space-y-2 p-3" :class="surface === 'top' ? 'pt-8' : ''">
      <div v-for="(row, index) in rows" :key="index" class="flex items-center gap-2.5 rounded-md bg-chosen p-1.5">
        <span class="size-6 shrink-0 rounded" :class="row.mark" />
        <span class="h-2 rounded-full bg-ink" :class="row.line" />
        <span class="ml-auto h-2 w-8 rounded-full bg-problem" />
      </div>
    </div>
    <div v-if="surface === 'bars'" class="ui-glass-bar absolute inset-x-0 bottom-0 flex h-11 items-center justify-around border-t border-line">
      <span v-for="tool in 5" :key="tool" class="size-4 rounded-full bg-current opacity-70" />
    </div>
    <div v-else-if="surface === 'top'" class="ui-glass-top absolute inset-x-0 top-0 flex h-11 items-center gap-3 px-3">
      <span class="size-4 rounded-full bg-current opacity-70" />
      <span class="h-2 w-24 rounded-full bg-current opacity-70" />
    </div>
    <template v-else>
      <div class="absolute inset-0 bg-scrim" />
      <div v-if="surface === 'sheets' || surface === 'actions'" class="ui-glass-sheet absolute inset-x-0 bottom-0 h-16 rounded-t-xl shadow-float">
        <div class="mx-auto mt-1.5 h-1 w-8 rounded-full bg-tap" />
        <div class="mx-4 mt-3 h-2 w-24 rounded-full bg-ink" />
      </div>
      <div v-else-if="surface === 'panels'" class="ui-glass-sheet absolute inset-y-0 right-0 w-2/5 shadow-float">
        <div class="mx-3 mt-4 h-2 w-16 rounded-full bg-ink" />
        <div class="mx-3 mt-2.5 h-2 w-20 rounded-full bg-muted" />
        <div class="mx-3 mt-2.5 h-2 w-12 rounded-full bg-muted" />
      </div>
      <div v-else class="ui-glass-sheet absolute inset-x-10 top-5 bottom-5 rounded-lg shadow-float">
        <div class="mx-4 mt-4 h-2 w-20 rounded-full bg-ink" />
        <div class="mx-4 mt-2.5 h-2 w-28 rounded-full bg-muted" />
      </div>
    </template>
  </div>
</template>
