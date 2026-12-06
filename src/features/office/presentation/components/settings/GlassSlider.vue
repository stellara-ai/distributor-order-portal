<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { GLASS_STEPS } from '@core/brandStyle'

/**
 * One glass strength, from solid to the most glass the app allows (`glassOf`). While the thumb moves
 * the strength is shown at once (`preview`); it is saved once the thumb is let go (or a key moves
 * it), so a drag is one save, not dozens.
 */
const props = defineProps<{ id: string; label: string; value: number }>()
const emit = defineEmits<{ save: [value: number]; preview: [value: number] }>()
const { t } = useI18n()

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
      :min="GLASS_STEPS.least"
      :max="GLASS_STEPS.most"
      :step="GLASS_STEPS.step"
      :value="shown"
      :aria-label="label"
      :aria-valuetext="shown === 0 ? t('businessSettings.brand.glass.solid') : t('businessSettings.brand.glass.value', { value: shown })"
      @input="(shown = read($event)), emit('preview', shown)"
      @change="emit('save', read($event))"
    />
    <span class="tabular w-14 shrink-0 text-right text-sm font-semibold whitespace-nowrap text-muted" aria-hidden="true">
      {{ shown === 0 ? t('businessSettings.brand.glass.solid') : t('businessSettings.brand.glass.value', { value: shown }) }}
    </span>
  </div>
</template>
