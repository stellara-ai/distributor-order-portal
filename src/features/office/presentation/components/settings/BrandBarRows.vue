<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { barFills } from '@core/barColors'
import type { SettingKey } from '@core/settings'
import type { SettingEdit } from '../../../model/settings'
import BrandPreview from './BrandPreview.vue'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'
import SettingText from './SettingText.vue'
import { typedColor } from './typedColor'

/**
 * The bars' color (owner, 2026-12-06): plain, the main color or its own; the bottom bar on a phone
 * plain or the same. A preview shows both bars; the whole app changes at once. Their shadow is under
 * Depth, their glass under Glass.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()

const text = (key: SettingKey) => (typeof props.get(key) === 'string' ? (props.get(key) as string) : undefined)
const primary = computed(() => text('brand.primary'))
const bar = computed(() => text('brand.bar'))
const barStyle = computed(() => text('brand.barStyle') ?? 'neutral')
const barColor = computed(() => text('brand.barColor'))
const bars = computed(() => barFills({ primary: primary.value, barStyle: barStyle.value, barColor: barColor.value, bottomBar: text('brand.bottomBar') }))
const color = (value: string) => emit('save', [{ key: 'brand.barColor', value: typedColor(value) }])
</script>

<template>
  <div class="p-4">
    <BrandPreview :name="text('business.name') ?? ''" :primary="primary" :bar="bar" :primary-text="get('brand.primaryText')" :secondary-text="get('brand.secondaryText')" :top="bars.top" :bottom="bars.bottom" :background="text('brand.background')" />
  </div>
  <SettingRow :label="t('businessSettings.brand.bars')" :hint="t('businessSettings.brand.barsHint')" for-id="brand-bar-color" :saved="saved === 'brand.barStyle' || saved === 'brand.barColor'" :error="errors['brand.barStyle'] ?? errors['brand.barColor']">
    <SettingChoice
      :label="t('businessSettings.brand.bars')"
      :options="[
        { value: 'neutral', label: t('businessSettings.brand.barStyles.neutral') },
        { value: 'main', label: t('businessSettings.brand.barStyles.main') },
        { value: 'custom', label: t('businessSettings.brand.barStyles.custom') },
      ]"
      :value="barStyle"
      @choose="emit('save', [{ key: 'brand.barStyle', value: $event }])"
    />
    <div v-if="barStyle === 'custom'" class="mt-3 flex flex-wrap items-center gap-3">
      <input type="color" class="size-12 shrink-0 cursor-pointer rounded-lg border border-edge bg-chosen p-1" :value="barColor ?? bar ?? '#f4f4f6'" :aria-label="t('businessSettings.brand.barColor')" @change="color(($event.target as HTMLInputElement).value)" />
      <SettingText id="brand-bar-color" class="max-w-36" :value="barColor ?? ''" placeholder="#ffffff" @save="color($event)" />
    </div>
  </SettingRow>
  <SettingRow v-if="barStyle !== 'neutral'" :label="t('businessSettings.brand.bottomBar')" :hint="t('businessSettings.brand.bottomBarHint')" :saved="saved === 'brand.bottomBar'" :error="errors['brand.bottomBar']">
    <SettingChoice
      :label="t('businessSettings.brand.bottomBar')"
      :options="[
        { value: 'neutral', label: t('businessSettings.brand.bottomBars.neutral') },
        { value: 'same', label: t('businessSettings.brand.bottomBars.same') },
      ]"
      :value="text('brand.bottomBar') ?? 'neutral'"
      @choose="emit('save', [{ key: 'brand.bottomBar', value: $event }])"
    />
  </SettingRow>
</template>
