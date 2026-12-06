<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { Depth } from '@core/brandStyle'
import type { SettingKey } from '@core/settings'
import type { SettingEdit } from '../../../model/settings'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'

/**
 * Depth (owner, 2026-12-05): how far cards, and the buttons that do something, stand off the page:
 * Flat, Soft (the look's own) or Lifted, set apart. Each saves on tap and the whole app changes at
 * once, this screen's own cards and buttons included.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()

const chosen = (key: SettingKey): Depth => (typeof props.get(key) === 'string' ? (props.get(key) as Depth) : 'soft')
const options = computed(() => [
  { value: 'flat', label: t('businessSettings.brand.depths.flat') },
  { value: 'soft', label: t('businessSettings.brand.depths.soft') },
  { value: 'lifted', label: t('businessSettings.brand.depths.lifted') },
])
const rows = computed(() => [
  { key: 'brand.cardDepth' as const, label: t('businessSettings.brand.cardDepth'), hint: t('businessSettings.brand.cardDepthHint') },
  { key: 'brand.buttonDepth' as const, label: t('businessSettings.brand.buttonDepth'), hint: t('businessSettings.brand.buttonDepthHint') },
])
</script>

<template>
  <SettingRow v-for="row in rows" :key="row.key" :label="row.label" :hint="row.hint" :saved="saved === row.key" :error="errors[row.key]">
    <SettingChoice :label="row.label" :options="options" :value="chosen(row.key)" @choose="emit('save', [{ key: row.key, value: $event }])" />
  </SettingRow>
</template>
