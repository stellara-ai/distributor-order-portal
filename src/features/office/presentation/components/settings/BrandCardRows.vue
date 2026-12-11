<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { SettingKey } from '@core/settings'
import { CARD, type CardBorder, type CardSetting, LOOK_ELEVATION, PICTURE_ELEVATION, type PictureCardSetting, pictureCardSetting, pictureCorners, type Surfaces } from '@core/surfaces'
import type { SettingEdit } from '../../../model/settings'
import RangeSlider from './RangeSlider.vue'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'

/**
 * Cards (owner, 2026-12-05): their border (none, solid or dashed) and its thickness, how far they
 * stand off the page (elevation) and how far their shadow reaches past their edges (spread). All are
 * one `brand.card`; a choice saves on tap, a slider when its thumb is let go, and the whole app
 * (`try`) and the sample card under them change at once. Dark mode keeps the look's shadows but for a
 * flat card; high contrast draws a plain line. The same rows set the picture cards, each its own look
 * (owner, 2026-12-12): `setting` names which, and they add the corners.
 */
type CardKey = 'brand.card' | 'brand.productCard' | 'brand.favoriteCard'
const props = withDefaults(defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>>; setting?: CardKey }>(), {
  saved: undefined,
  setting: 'brand.card',
})
const emit = defineEmits<{ save: [changes: SettingEdit[]]; try: [surfaces: Surfaces] }>()
const { t } = useI18n()

const key = computed(() => props.setting satisfies SettingKey)
const picture = computed(() => props.setting !== 'brand.card')
/** Where it stands until the business moves it: the look's for cards, the picture cards' own lift. */
const startElevation = computed(() => (picture.value ? PICTURE_ELEVATION : LOOK_ELEVATION))
const id = computed(() => props.setting.replace('.', '-'))
const surface: Record<CardKey, keyof Surfaces> = { 'brand.card': 'card', 'brand.productCard': 'productCard', 'brand.favoriteCard': 'favoriteCard' }
// The picture schema is the card's with corners: a card never has them, so one schema reads all three.
const stored = computed<PictureCardSetting>(() => {
  const parsed = pictureCardSetting.safeParse(props.get(key.value) ?? {})
  return parsed.success ? parsed.data : {}
})
const live = ref<PictureCardSetting>({ ...stored.value })
watch(stored, (value) => (live.value = { ...value }))
watch(
  () => props.errors[key.value],
  (error) => error && (live.value = { ...stored.value }),
)
const border = computed<CardBorder>(() => live.value.border ?? 'solid')

function change(part: PictureCardSetting): PictureCardSetting {
  live.value = { ...live.value, ...part }
  emit('try', { [surface[props.setting]]: live.value })
  return live.value
}
const save = (part: CardSetting | Pick<PictureCardSetting, 'corners'>) => emit('save', [{ key: key.value, value: change(part) }])

const borders = computed(() => [
  { value: 'none' as const, label: t('businessSettings.brand.card.borders.none') },
  { value: 'solid' as const, label: t('businessSettings.brand.card.borders.solid') },
  { value: 'dashed' as const, label: t('businessSettings.brand.card.borders.dashed') },
])
const widths = computed(() => [1, 2, 3].map((value) => ({ value, label: t('businessSettings.brand.card.pixels', { value }) })))
const elevationText = (value: number) => (value === 0 ? t('businessSettings.brand.depths.flat') : t('businessSettings.brand.card.level', { value }))
const spreadText = (value: number) => t('businessSettings.brand.card.pixels', { value })
const cornerWords = computed<Record<(typeof pictureCorners)[number], string>>(() => ({
  small: t('businessSettings.brand.pictureCards.corners.small'),
  medium: t('businessSettings.brand.pictureCards.corners.medium'),
  large: t('businessSettings.brand.pictureCards.corners.large'),
}))
const corners = computed(() => pictureCorners.map((value) => ({ value, label: cornerWords.value[value] })))
</script>

<template>
  <!-- A card as the app draws it, on the page, so the border and shadow being chosen can be seen. -->
  <div class="p-4" aria-hidden="true">
    <div class="rounded-lg bg-ground p-6">
      <div v-if="picture" class="ui-picture-card mx-auto flex max-w-56 flex-col gap-2 p-3" :class="setting === 'brand.productCard' ? 'ui-product-card' : 'ui-favorite-card'">
        <span class="aspect-[5/4] rounded-xl bg-brand-tint" />
        <span class="mx-auto h-2 w-24 rounded-full bg-ink" />
        <span class="mx-auto h-2 w-16 rounded-full bg-muted" />
      </div>
      <div v-else class="ui-card flex items-center gap-3 rounded-xl p-3">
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
  <SettingRow :label="t('businessSettings.brand.card.elevation')" :hint="t('businessSettings.brand.card.elevationHint')" :for-id="`${id}-elevation`">
    <RangeSlider
      :id="`${id}-elevation`"
      :label="t('businessSettings.brand.card.elevation')"
      :value="live.elevation ?? startElevation"
      :min="CARD.elevation.least"
      :max="CARD.elevation.most"
      :step="CARD.elevation.step"
      :text="elevationText"
      @preview="change({ elevation: $event })"
      @save="save({ elevation: $event })"
    />
  </SettingRow>
  <SettingRow :label="t('businessSettings.brand.card.spread')" :hint="t('businessSettings.brand.card.spreadHint')" :for-id="`${id}-spread`">
    <RangeSlider
      :id="`${id}-spread`"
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
  <SettingRow v-if="picture" :label="t('businessSettings.brand.pictureCards.cornersLabel')">
    <SettingChoice :label="t('businessSettings.brand.pictureCards.cornersLabel')" :options="corners" :value="live.corners ?? 'medium'" @choose="save({ corners: $event })" />
  </SettingRow>
</template>
