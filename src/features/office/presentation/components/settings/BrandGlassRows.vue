<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { SettingKey } from '@core/settings'
import { GLASS, type GlassSetting, type GlassSurface, glassSetting, glassSurfaces, hardToRead, type PanelGlass, SOLID, type Surfaces } from '@core/surfaces'
import type { SettingEdit } from '../../../model/settings'
import RangeSlider from './RangeSlider.vue'
import SettingRow from './SettingRow.vue'
import SurfacePreview from './SurfacePreview.vue'

/**
 * Glass (owner, 2026-12-05), one row for each panel that floats over the page: the bars at the bottom
 * of a phone, sheets from the bottom, side panels from the right, and modals. Each has two sliders.
 * Opacity is how much of the panel's own color covers what lies under it; blur is how far what shows
 * through is smeared. A sample under them, and the whole app (`try`), change as they move; it is saved
 * as one `brand.glass` when the thumb is let go. Clear and sharp together is said to be hard to read,
 * not refused. High contrast and a phone set to reduce transparency keep every panel solid.
 */
const props = defineProps<{
  get: (key: SettingKey) => unknown
  saved?: SettingKey
  errors: Partial<Record<SettingKey, string>>
  /** Which surfaces' rows to show: the bars' sit with the bars, the panels' together. */
  surfaces: readonly GlassSurface[]
}>()
const emit = defineEmits<{ save: [changes: SettingEdit[]]; try: [surfaces: Surfaces] }>()
const { t } = useI18n()

const key = 'brand.glass' satisfies SettingKey
const stored = computed<GlassSetting>(() => {
  const parsed = glassSetting.safeParse(props.get(key) ?? {})
  return parsed.success ? parsed.data : {}
})
/** What each sample shows: what is being chosen, else what is saved. */
const live = ref<GlassSetting>({ ...stored.value })
watch(stored, (value) => (live.value = { ...value }))
watch(
  () => props.errors[key],
  (error) => error && (live.value = { ...stored.value }),
)
const of = (surface: GlassSurface): PanelGlass => live.value[surface] ?? SOLID

function move(surface: GlassSurface, part: Partial<PanelGlass>): GlassSetting {
  live.value = { ...live.value, [surface]: { ...of(surface), ...part } }
  emit('try', { glass: live.value })
  return live.value
}

const percent = (value: number) => t('businessSettings.brand.glass.percent', { value })
const pixels = (value: number) => t('businessSettings.brand.glass.pixels', { value })
const rows = computed(() => {
  const words: Record<GlassSurface, { label: string; hint: string }> = {
    top: { label: t('businessSettings.brand.glass.top'), hint: t('businessSettings.brand.glass.topHint') },
    bars: { label: t('businessSettings.brand.glass.bars'), hint: t('businessSettings.brand.glass.barsHint') },
    sheets: { label: t('businessSettings.brand.glass.sheets'), hint: t('businessSettings.brand.glass.sheetsHint') },
    panels: { label: t('businessSettings.brand.glass.panels'), hint: t('businessSettings.brand.glass.panelsHint') },
    modals: { label: t('businessSettings.brand.glass.modals'), hint: t('businessSettings.brand.glass.modalsHint') },
  }
  return glassSurfaces.filter((surface) => props.surfaces.includes(surface)).map((surface) => ({
    surface,
    ...words[surface],
    opacity: t('businessSettings.brand.glass.named', { surface: words[surface].label, part: t('businessSettings.brand.glass.opacity') }),
    blur: t('businessSettings.brand.glass.named', { surface: words[surface].label, part: t('businessSettings.brand.glass.blur') }),
  }))
})
</script>

<template>
  <SettingRow
    v-for="row in rows"
    :key="row.surface"
    :label="row.label"
    :hint="row.hint"
    :for-id="`brand-${row.surface}-opacity`"
    :saved="saved === key"
    :error="errors[key]"
    :warning="hardToRead(of(row.surface)) ? t('businessSettings.brand.glass.hardToRead') : undefined"
  >
    <p class="text-sm text-muted">{{ t('businessSettings.brand.glass.opacity') }}</p>
    <RangeSlider
      :id="`brand-${row.surface}-opacity`"
      :label="row.opacity"
      :value="of(row.surface).opacity"
      :min="GLASS.opacity.least"
      :max="GLASS.opacity.most"
      :step="GLASS.opacity.step"
      :text="percent"
      @preview="move(row.surface, { opacity: $event })"
      @save="emit('save', [{ key, value: move(row.surface, { opacity: $event }) }])"
    />
    <p class="mt-1 text-sm text-muted">{{ t('businessSettings.brand.glass.blur') }}</p>
    <RangeSlider
      :id="`brand-${row.surface}-blur`"
      :label="row.blur"
      :value="of(row.surface).blur"
      :min="GLASS.blur.least"
      :max="GLASS.blur.most"
      :step="GLASS.blur.step"
      :text="pixels"
      @preview="move(row.surface, { blur: $event })"
      @save="emit('save', [{ key, value: move(row.surface, { blur: $event }) }])"
    />
    <SurfacePreview :surface="row.surface" :glass="of(row.surface)" />
  </SettingRow>
</template>
