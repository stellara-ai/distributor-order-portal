<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { brandColours } from '@core/contrast'

/**
 * The business's colours as its people will see them, while they are chosen: the top bar with its
 * name on the page's background, a quantity entered, a chosen row and the main button. Says so when a light colour is shown
 * a little darker for text, so it can be read.
 */
const props = defineProps<{ name: string; primary?: string; bar?: string; background?: string }>()
const { t } = useI18n()

const base = '#7c3aed'
const colours = computed(() => brandColours(props.primary ?? base, props.bar))
const fill = computed(() => props.primary ?? base)
</script>

<template>
  <figure class="overflow-hidden rounded-lg border border-line bg-ground" :style="background ? { background } : undefined" :aria-label="t('businessSettings.brand.preview')">
    <div class="flex min-h-12 items-center px-4 font-bold" :style="{ background: bar ?? background ?? 'var(--color-ground)', color: colours.onBar ?? 'var(--color-ink)' }">{{ name }}</div>
    <div class="space-y-3 p-4">
      <div class="flex items-center gap-3 rounded-lg px-3 py-2.5" :style="{ background: `color-mix(in oklab, ${fill} 7%, white)` }">
        <span class="tabular text-2xl font-bold" :style="{ color: colours.text }">{{ t('businessSettings.brand.sampleQuantity') }}</span>
        <span class="font-semibold">{{ t('businessSettings.brand.sample') }}</span>
      </div>
      <button type="button" tabindex="-1" class="min-h-12 w-full rounded-lg font-bold" :style="{ background: fill, color: colours.onPrimary }">
        {{ t('businessSettings.brand.sampleButton') }}
      </button>
    </div>
    <figcaption v-if="colours.primaryAdjusted" class="border-t border-line px-4 py-2.5 text-sm text-muted">{{ t('businessSettings.brand.adjusted') }}</figcaption>
  </figure>
</template>
