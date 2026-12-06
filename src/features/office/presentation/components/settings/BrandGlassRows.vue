<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { SettingKey } from '@core/settings'
import type { SettingEdit } from '../../../model/settings'
import GlassSlider from './GlassSlider.vue'
import SettingRow from './SettingRow.vue'

/**
 * Glass (owner, 2026-12-05): how much the bars at the bottom, and the sheets, drawers and dialogs, let
 * what lies under them show through, blurred. Each is one slider from solid; the whole app changes
 * once it is saved. High contrast and a phone set to reduce transparency keep them solid.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()

const strength = (key: SettingKey) => (typeof props.get(key) === 'number' ? (props.get(key) as number) : 0)
const rows = computed(() => [
  { key: 'brand.toolbarGlass', id: 'brand-toolbar-glass', label: t('businessSettings.brand.glass.toolbar'), hint: t('businessSettings.brand.glass.toolbarHint') },
  { key: 'brand.sheetGlass', id: 'brand-sheet-glass', label: t('businessSettings.brand.glass.sheet'), hint: t('businessSettings.brand.glass.sheetHint') },
] as const)
</script>

<template>
  <SettingRow v-for="row in rows" :key="row.key" :label="row.label" :hint="row.hint" :for-id="row.id" :saved="saved === row.key" :error="errors[row.key]">
    <GlassSlider :id="row.id" :label="row.label" :value="strength(row.key)" @save="emit('save', [{ key: row.key, value: $event }])" />
  </SettingRow>
</template>
