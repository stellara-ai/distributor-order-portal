<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { SettingKey } from '@core/settings'
import { CARD, type CardBorder, type CardSetting, cardSetting, LOOK_ELEVATION, type Surfaces } from '@core/surfaces'
import type { SettingEdit } from '../../../model/settings'
import RangeSlider from './RangeSlider.vue'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'

/**
 * Cards (owner, 2026-12-05): their border (none, solid or dashed) and its thickness, how far they
 * stand off the page (elevation) and how far their shadow reaches past their edges (spread). All are
 * one `brand.card`; a choice saves on tap, a slider when its thumb is let go, and the whole app
 * (`try`) and the sample card under them change at once. Dark mode keeps the look's shadows but for a
 * flat card; high contrast draws a plain line.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]]; try: [surfaces: Surfaces] }>()
const { t } = useI18n()

const key = 'brand.card' satisfies SettingKey
const stored = computed<CardSetting>(() => {
  const parsed = cardSetting.safeParse(props.get(key) ?? {})
  return parsed.success ? parsed.data : {}
})
const live = ref<CardSetting>({ ...stored.value })
watch(stored, (value) => (live.value = { ...value }))
watch(
  () => props.errors[key],
  (error) => error && (live.value = { ...stored.value }),
)
const border = computed<CardBorder>(() => live.value.border ?? 'solid')

function change(part: CardSetting): CardSetting {
  live.value = { ...live.value, ...part }
  emit('try', { card: live.value })
  return live.value
}
const save = (part: CardSetting) => emit('save', [{ key, value: change(part) }])

const borders = computed(() => [
  { value: 'none' as const, label: t('businessSettings.brand.card.borders.none') },
  { value: 'solid' as const, label: t('businessSettings.brand.card.borders.solid') },
  { value: 'dashed' as const, label: t('businessSettings.brand.card.borders.dashed') },
])
const widths = computed(() => [1, 2, 3].map((value) => ({ value, label: t('businessSettings.brand.card.pixels', { value }) })))
const elevationText = (value: number) => (value === 0 ? t('businessSettings.brand.depths.flat') : t('businessSettings.brand.card.level', { value }))
const spreadText = (value: number) => t('businessSettings.brand.card.pixels', { value })
</script>

<template>
  <!-- A card as the app draws it, on the page, so the border and shadow being chosen can be seen. -->
  <div class="p-4" aria-hidden="true">
    <div class="rounded-lg bg-ground p-6">
      <div class="ui-card flex items-center gap-3 rounded-xl p-3">
        <span class="size-8 shrink-0 rounded bg-brand" />
        <span class="h-2 w-28 rounded-full bg-ink" />
        <span class="ml-auto h-2 w-10 rounded-full bg-muted" />
      </div>
    </div>
  </div>
  <SettingRow :label="t('businessSettings.brand.card.border')" :saved="saved === key" :error="errors[key]">
    <SettingChoice :label="t('businessSettings.brand.card.border')" :options="borders" :value="border" @choose="save({ border: $event })" />
  </SettingRow>
  <SettingRow v-if="border !== 'none'" follow-up :label="t('businessSettings.brand.card.width')">
    <SettingChoice :label="t('businessSettings.brand.card.width')" :options="widths" :value="live.width ?? CARD.width.least" @choose="save({ width: $event })" />
  </SettingRow>
  <SettingRow :label="t('businessSettings.brand.card.elevation')" :hint="t('businessSettings.brand.card.elevationHint')" for-id="brand-card-elevation">
    <RangeSlider
      id="brand-card-elevation"
      :label="t('businessSettings.brand.card.elevation')"
      :value="live.elevation ?? LOOK_ELEVATION"
      :min="CARD.elevation.least"
      :max="CARD.elevation.most"
      :step="CARD.elevation.step"
      :text="elevationText"
      @preview="change({ elevation: $event })"
      @save="save({ elevation: $event })"
    />
  </SettingRow>
  <SettingRow :label="t('businessSettings.brand.card.spread')" :hint="t('businessSettings.brand.card.spreadHint')" for-id="brand-card-spread">
    <RangeSlider
      id="brand-card-spread"
      :label="t('businessSettings.brand.card.spread')"
      :value="live.spread ?? 0"
      :min="CARD.spread.least"
      :max="CARD.spread.most"
      :step="CARD.spread.step"
      :text="spreadText"
      @preview="change({ spread: $event })"
      @save="save({ spread: $event })"
    />
  </SettingRow>
</template>
