<script setup lang="ts">
import { appBrand } from '@core/appBrand'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { brandColors, textOn, textOnChosen } from '@core/contrast'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * The business's colors as its people will see them, while they are chosen: the top bar with its
 * name and the bottom bar of a phone (each plain or colored), on the page's background, a chosen tab and a link in the secondary color, a quantity
 * entered, a chosen row and the main button. Says so when a light color is shown
 * a little darker for text, so it can be read.
 */
const props = defineProps<{ name: string; primary?: string; bar?: string; /** Text on each color: auto, white or black. */ primaryText?: unknown; secondaryText?: unknown; background?: string; /** The bars' fills, where colored. */ top?: string; bottom?: string }>()
const { t } = useI18n()

const base = appBrand.primary
const colors = computed(() => brandColors(props.primary ?? base, props.bar, { primaryText: props.primaryText, secondaryText: props.secondaryText }))
const fill = computed(() => props.primary ?? base)
/** The chosen tab and links: the secondary color where it shows on a light page, else the main one. */
const barLook = (bar: string | undefined) => (bar ? { background: bar, color: bar === fill.value ? textOnChosen(bar, props.primaryText) : textOn(bar) } : { background: props.background ?? 'var(--color-ground)', color: 'var(--color-ink)' })
const accent = computed(() => (colors.value.secondaryText ? { fill: props.bar ?? fill.value, on: colors.value.onSecondary, text: colors.value.secondaryText } : { fill: fill.value, on: colors.value.onPrimary, text: colors.value.text }))
</script>

<template>
  <figure class="overflow-hidden rounded-lg border border-line bg-ground" :style="background ? { background } : undefined" :aria-label="t('businessSettings.brand.preview')">
    <div class="flex min-h-12 items-center border-b border-line px-4 font-bold" :style="barLook(top)">{{ name }}</div>
    <div class="space-y-3 p-4">
      <div class="flex items-center gap-4">
        <div class="grid flex-1 grid-cols-2 gap-1 rounded-lg bg-track p-1 text-sm font-semibold" aria-hidden="true">
          <span class="rounded-lg px-2 py-1.5 text-center" :style="{ background: accent.fill, color: accent.on }">{{ t('businessSettings.brand.sampleTab') }}</span>
          <span class="px-2 py-1.5 text-center text-muted">{{ t('businessSettings.brand.sampleOtherTab') }}</span>
        </div>
        <span class="shrink-0 text-sm font-semibold underline underline-offset-4" :style="{ color: accent.text }">{{ t('businessSettings.brand.sampleLink') }}</span>
      </div>
      <div class="flex items-center gap-3 rounded-lg px-3 py-2.5" :style="{ background: `color-mix(in oklab, ${fill} 7%, white)` }">
        <span class="tabular text-2xl font-bold" :style="{ color: colors.text }">{{ t('businessSettings.brand.sampleQuantity') }}</span>
        <span class="font-semibold">{{ t('businessSettings.brand.sample') }}</span>
      </div>
      <button type="button" tabindex="-1" class="min-h-12 w-full rounded-lg font-bold" :style="{ background: fill, color: colors.onPrimary }">
        {{ t('businessSettings.brand.sampleButton') }}
      </button>
    </div>
    <div class="flex min-h-11 items-center justify-around border-t border-line" :style="barLook(bottom)" aria-hidden="true">
      <AppIcon name="chevron-left" :size="20" />
      <AppIcon name="search" :size="20" />
      <AppIcon name="filter" :size="20" />
      <AppIcon name="bell" :size="20" />
    </div>
    <figcaption v-if="colors.primaryAdjusted" class="border-t border-line px-4 py-2.5 text-sm text-muted">{{ t('businessSettings.brand.adjusted') }}</figcaption>
  </figure>
</template>
