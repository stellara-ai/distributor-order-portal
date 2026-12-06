<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { SettingKey } from '@core/settings'
import { type Depth, depths, type FieldStyle, fieldStyles, type Surfaces } from '@core/surfaces'
import type { SettingEdit } from '../../../model/settings'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'

/**
 * Text fields and buttons (owner, 2026-12-05): every field outlined, filled or underlined, through the
 * one field style (`.ui-field`), with a sample under the choice; and how far the buttons that do
 * something stand off the page, Flat, Soft (the look's own) or Lifted. Each saves on tap, and the
 * whole app (`try`) changes at once, this screen's own fields and buttons included.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]]; try: [surfaces: Surfaces] }>()
const { t } = useI18n()

const fieldStyle = computed<FieldStyle>(() => fieldStyles.find((style) => style === props.get('brand.fieldStyle')) ?? 'outlined')
const buttonDepth = computed<Depth>(() => depths.find((depth) => depth === props.get('brand.buttonDepth')) ?? 'soft')

const styleOptions = computed(() => [
  { value: 'outlined' as const, label: t('businessSettings.brand.fieldStyles.outlined') },
  { value: 'filled' as const, label: t('businessSettings.brand.fieldStyles.filled') },
  { value: 'underlined' as const, label: t('businessSettings.brand.fieldStyles.underlined') },
])
const depthOptions = computed(() => [
  { value: 'flat' as const, label: t('businessSettings.brand.depths.flat') },
  { value: 'soft' as const, label: t('businessSettings.brand.depths.soft') },
  { value: 'lifted' as const, label: t('businessSettings.brand.depths.lifted') },
])

function chooseStyle(value: FieldStyle) {
  emit('try', { fieldStyle: value })
  emit('save', [{ key: 'brand.fieldStyle', value }])
}
function chooseDepth(value: Depth) {
  emit('try', { buttonDepth: value })
  emit('save', [{ key: 'brand.buttonDepth', value }])
}
</script>

<template>
  <SettingRow :label="t('businessSettings.brand.fieldStyle')" :hint="t('businessSettings.brand.fieldStyleHint')" :saved="saved === 'brand.fieldStyle'" :error="errors['brand.fieldStyle']">
    <SettingChoice :label="t('businessSettings.brand.fieldStyle')" :options="styleOptions" :value="fieldStyle" @choose="chooseStyle" />
    <!-- A field as every form draws it, in the style being chosen. -->
    <div class="ui-field mt-3 flex h-12 max-w-72 items-center px-3 text-faint" aria-hidden="true">{{ t('businessSettings.brand.fieldSample') }}</div>
  </SettingRow>
  <SettingRow :label="t('businessSettings.brand.buttonDepth')" :hint="t('businessSettings.brand.buttonDepthHint')" :saved="saved === 'brand.buttonDepth'" :error="errors['brand.buttonDepth']">
    <SettingChoice :label="t('businessSettings.brand.buttonDepth')" :options="depthOptions" :value="buttonDepth" @choose="chooseDepth" />
  </SettingRow>
</template>
