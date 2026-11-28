<script setup lang="ts">
import AppIcon from './AppIcon.vue'

/**
 * Previous and next, around where you are ("2 of 7"), for items shown one at a time. Swiping does
 * the same; these are the way that can be seen, and the one for a mouse or a screen reader.
 */
defineProps<{ position: string; previousLabel: string; nextLabel: string; canPrevious: boolean; canNext: boolean }>()
const emit = defineEmits<{ previous: []; next: [] }>()
const button = 'pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-tap disabled:opacity-35'
</script>

<template>
  <nav class="flex items-center justify-between gap-2" :aria-label="position">
    <button type="button" :class="button" :disabled="!canPrevious" :aria-label="previousLabel" @click="emit('previous')">
      <AppIcon name="chevron-left" />
    </button>
    <span class="tabular text-sm font-semibold text-muted" aria-live="polite">{{ position }}</span>
    <button type="button" :class="button" :disabled="!canNext" :aria-label="nextLabel" @click="emit('next')">
      <AppIcon name="chevron-right" />
    </button>
  </nav>
</template>
