<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { barFills } from '@core/barColors'
import type { SettingKey } from '@core/settings'
import { type Depth, depths, type Surfaces } from '@core/surfaces'
import type { SettingEdit } from '../../../model/settings'
import BrandGlassRows from './BrandGlassRows.vue'
import BrandPreview from './BrandPreview.vue'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'
import SettingText from './SettingText.vue'
import ToggleSwitch from '@/shared/ToggleSwitch.vue'
import { typedColor } from './typedColor'

/**
 * The bars (owner, 2026-12-06): their color (plain, the main color or its own; the bottom bar on a
 * phone plain or the same), the top bar's shadow on the screen under it and whether it waits for
 * something to scroll under it, and the glass of the top bar and of the bars at the bottom of a phone. A preview shows both bars; the whole app changes at once.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]]; try: [surfaces: Surfaces] }>()
const { t } = useI18n()

const text = (key: SettingKey) => (typeof props.get(key) === 'string' ? (props.get(key) as string) : undefined)
const primary = computed(() => text('brand.primary'))
const bar = computed(() => text('brand.bar'))
const barStyle = computed(() => text('brand.barStyle') ?? 'neutral')
const barColor = computed(() => text('brand.barColor'))
const bars = computed(() => barFills({ primary: primary.value, barStyle: barStyle.value, barColor: barColor.value, bottomBar: text('brand.bottomBar') }))
const color = (value: string) => emit('save', [{ key: 'brand.barColor', value: typedColor(value) }])

const depth = computed<Depth>(() => depths.find((one) => one === props.get('brand.topBarDepth')) ?? 'soft')
const depthOptions = computed(() => [
  { value: 'flat' as const, label: t('businessSettings.brand.depths.flat') },
  { value: 'soft' as const, label: t('businessSettings.brand.depths.soft') },
  { value: 'lifted' as const, label: t('businessSettings.brand.depths.lifted') },
])
const flatAtRest = computed(() => props.get('brand.topBarFlatAtRest') === true)
function flipRest() {
  const value = !flatAtRest.value
  emit('try', { topBarFlatAtRest: value })
  emit('save', [{ key: 'brand.topBarFlatAtRest', value }])
}
function chooseDepth(value: Depth) {
  emit('try', { topBarDepth: value })
  emit('save', [{ key: 'brand.topBarDepth', value }])
}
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
<SettingRow :label="t('businessSettings.brand.topBarDepth')" :hint="t('businessSettings.brand.topBarDepthHint')" :saved="saved === 'brand.topBarDepth'" :error="errors['brand.topBarDepth']">
    <SettingChoice :label="t('businessSettings.brand.topBarDepth')" :options="depthOptions" :value="depth" @choose="chooseDepth" />
  </SettingRow>
  <div class="px-4 py-3">
    <ToggleSwitch flush :label="t('businessSettings.brand.topBarFlatAtRest')" :hint="t('businessSettings.brand.topBarFlatAtRestHint')" :on="flatAtRest" @flip="flipRest" />
    <p v-if="errors['brand.topBarFlatAtRest']" class="mt-1 text-sm font-semibold text-problem" role="alert">{{ errors['brand.topBarFlatAtRest'] }}</p>
  </div>
  <BrandGlassRows :get="get" :saved="saved" :errors="errors" :surfaces="['top', 'bars']" @save="emit('save', $event)" @try="emit('try', $event)" />
</template>
