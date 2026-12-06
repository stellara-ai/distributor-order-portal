<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { SettingKey } from '@core/settings'
import { type Depth, depths, type Surfaces } from '@core/surfaces'
import type { SettingEdit } from '../../../model/settings'
import SampleStates from './SampleStates.vue'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'

/**
 * Buttons (owner, 2026-12-05): how far the buttons that do something stand off the page, Flat, Soft
 * (the look's own) or Lifted. A main button and a plain one show it at rest, hovered (a desk) and
 * pressed; hover and press are worked out from the main color, not set. It saves on tap and the whole
 * app (`try`) changes at once.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]]; try: [surfaces: Surfaces] }>()
const { t } = useI18n()

const depth = computed<Depth>(() => depths.find((one) => one === props.get('brand.buttonDepth')) ?? 'soft')
const options = computed(() => [
  { value: 'flat' as const, label: t('businessSettings.brand.depths.flat') },
  { value: 'soft' as const, label: t('businessSettings.brand.depths.soft') },
  { value: 'lifted' as const, label: t('businessSettings.brand.depths.lifted') },
])
const state = ref<'rest' | 'hover' | 'pressed'>('rest')
const states = computed(() => [
  { value: 'rest' as const, label: t('businessSettings.brand.states.rest') },
  { value: 'hover' as const, label: t('businessSettings.brand.states.hover') },
  { value: 'pressed' as const, label: t('businessSettings.brand.states.pressed') },
])
/** A button as it looks in the state shown: the hover or press color, and no shadow while pressed. */
const main = computed(() => ({
  backgroundColor: state.value === 'hover' ? 'var(--color-brand-hover)' : state.value === 'pressed' ? 'var(--color-brand-press)' : undefined,
  boxShadow: state.value === 'pressed' ? 'none' : 'var(--shadow-raised)',
  scale: state.value === 'pressed' ? '0.985' : undefined,
}))
const plain = computed(() => ({
  backgroundColor: state.value === 'hover' ? 'color-mix(in oklab, var(--color-well) 45%, var(--color-tap))' : state.value === 'pressed' ? 'var(--color-tap)' : undefined,
  boxShadow: state.value === 'pressed' ? 'none' : 'var(--shadow-raised)',
  scale: state.value === 'pressed' ? '0.985' : undefined,
}))

function choose(value: Depth) {
  emit('try', { buttonDepth: value })
  emit('save', [{ key: 'brand.buttonDepth', value }])
}
</script>

<template>
  <div class="space-y-3 p-4">
    <SampleStates v-model="state" :label="t('businessSettings.brand.states.label')" :states="states" />
    <div class="flex flex-wrap gap-3 rounded-lg bg-ground p-5" aria-hidden="true">
      <span class="flex min-h-11 items-center rounded-lg bg-brand px-5 font-semibold text-on-brand" :style="main">{{ t('businessSettings.brand.sampleMain') }}</span>
      <span class="flex min-h-11 items-center rounded-lg border border-key-edge bg-key px-5 font-semibold" :style="plain">{{ t('businessSettings.brand.samplePlain') }}</span>
    </div>
  </div>
  <SettingRow :label="t('businessSettings.brand.buttonDepth')" :hint="t('businessSettings.brand.buttonDepthHint')" :saved="saved === 'brand.buttonDepth'" :error="errors['brand.buttonDepth']">
    <SettingChoice :label="t('businessSettings.brand.buttonDepth')" :options="options" :value="depth" @choose="choose" />
  </SettingRow>
</template>
