<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { SettingKey } from '@core/settings'
import { type Depth, depths, type Surfaces } from '@core/surfaces'
import type { SettingEdit } from '../../../model/settings'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'
import ToggleSwitch from '@/shared/ToggleSwitch.vue'

/**
 * The top bar's shadow on the screen under it (owner, 2026-12-06), and whether it waits for something
 * to scroll under it. Saved on tap; the whole app (`try`) changes at once.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]]; try: [surfaces: Surfaces] }>()
const { t } = useI18n()

const depth = computed<Depth>(() => depths.find((one) => one === props.get('brand.topBarDepth')) ?? 'soft')
const options = computed(() => [
  { value: 'flat' as const, label: t('businessSettings.brand.depths.flat') },
  { value: 'soft' as const, label: t('businessSettings.brand.depths.soft') },
  { value: 'lifted' as const, label: t('businessSettings.brand.depths.lifted') },
])
function choose(value: Depth) {
  emit('try', { topBarDepth: value })
  emit('save', [{ key: 'brand.topBarDepth', value }])
}
const flatAtRest = computed(() => props.get('brand.topBarFlatAtRest') === true)
function flipRest() {
  const value = !flatAtRest.value
  emit('try', { topBarFlatAtRest: value })
  emit('save', [{ key: 'brand.topBarFlatAtRest', value }])
}
</script>

<template>
  <SettingRow :label="t('businessSettings.brand.topBarDepth')" :hint="t('businessSettings.brand.topBarDepthHint')" :saved="saved === 'brand.topBarDepth'" :error="errors['brand.topBarDepth']">
    <SettingChoice :label="t('businessSettings.brand.topBarDepth')" :options="options" :value="depth" @choose="choose" />
  </SettingRow>
  <div class="px-4 py-3">
    <ToggleSwitch flush :label="t('businessSettings.brand.topBarFlatAtRest')" :hint="t('businessSettings.brand.topBarFlatAtRestHint')" :on="flatAtRest" @flip="flipRest" />
    <p v-if="errors['brand.topBarFlatAtRest']" class="mt-1 text-sm font-semibold text-problem" role="alert">{{ errors['brand.topBarFlatAtRest'] }}</p>
  </div>
</template>
