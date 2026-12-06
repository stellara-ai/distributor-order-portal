<script setup lang="ts">
import { ref, watch } from 'vue'

/**
 * One slider for a brand setting, with its value written beside it. While the thumb moves the value
 * is shown at once (`preview`); it is saved once the thumb is let go (or a key moves it), so a drag is
 * one save, not dozens.
 */
const props = defineProps<{ id: string; label: string; value: number; min: number; max: number; step: number; text: (value: number) => string }>()
const emit = defineEmits<{ save: [value: number]; preview: [value: number] }>()

const shown = ref(props.value)
watch(
  () => props.value,
  (value) => (shown.value = value),
)
const read = (event: Event) => Number((event.target as HTMLInputElement).value)
</script>

<template>
  <div class="flex items-center gap-3">
    <input
      :id="id"
      type="range"
      class="h-11 min-w-0 flex-1 cursor-pointer accent-brand"
      :min="min"
      :max="max"
      :step="step"
      :value="shown"
      :aria-label="label"
      :aria-valuetext="text(shown)"
      @input="(shown = read($event)), emit('preview', shown)"
      @change="emit('save', read($event))"
    />
    <span class="tabular w-16 shrink-0 text-right text-sm font-semibold whitespace-nowrap text-muted" aria-hidden="true">{{ text(shown) }}</span>
  </div>
</template>
