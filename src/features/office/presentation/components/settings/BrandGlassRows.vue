<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { SettingKey } from '@core/settings'
import type { SettingEdit } from '../../../model/settings'
import GlassPreview from './GlassPreview.vue'
import GlassSlider from './GlassSlider.vue'
import SettingRow from './SettingRow.vue'

type Panel = 'toolbar' | 'sheet' | 'dialog'

/**
 * Glass (owner, 2026-12-05): how much the bars at the bottom, the sheets and side drawers, and the
 * dialogs in the middle of a wider screen let what lies under them show through, blurred. Each is
 * one slider from solid, with a small piece of screen under it that changes as it moves; the whole
 * app changes as it moves too (`preview`), and keeps the strength once saved. A strength not saved
 * (a refused save, leaving the screen) is taken back. High contrast and a phone set to reduce
 * transparency keep them solid.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]]; preview: [panel: Panel, strength: number] }>()
const { t } = useI18n()

const keys = { toolbar: 'brand.toolbarGlass', sheet: 'brand.sheetGlass', dialog: 'brand.dialogGlass' } as const satisfies Record<Panel, SettingKey>
const stored = (panel: Panel) => (typeof props.get(keys[panel]) === 'number' ? (props.get(keys[panel]) as number) : 0)
/** The strength each preview shows: the one being chosen, else the one saved. */
const live = reactive<Record<Panel, number>>({ toolbar: stored('toolbar'), sheet: stored('sheet'), dialog: stored('dialog') })
for (const panel of Object.keys(keys) as Panel[]) {
  watch(() => stored(panel), (value) => (live[panel] = value))
  watch(
    () => props.errors[keys[panel]],
    (error) => {
      if (!error) return
      live[panel] = stored(panel)
      emit('preview', panel, stored(panel))
    },
  )
}
onBeforeUnmount(() => {
  for (const panel of Object.keys(keys) as Panel[]) if (live[panel] !== stored(panel)) emit('preview', panel, stored(panel))
})

function move(panel: Panel, strength: number) {
  live[panel] = strength
  emit('preview', panel, strength)
}

const rows = computed(() => [
  { panel: 'toolbar' as const, id: 'brand-toolbar-glass', label: t('businessSettings.brand.glass.toolbar'), hint: t('businessSettings.brand.glass.toolbarHint') },
  { panel: 'sheet' as const, id: 'brand-sheet-glass', label: t('businessSettings.brand.glass.sheet'), hint: t('businessSettings.brand.glass.sheetHint') },
  { panel: 'dialog' as const, id: 'brand-dialog-glass', label: t('businessSettings.brand.glass.dialog'), hint: t('businessSettings.brand.glass.dialogHint') },
])
</script>

<template>
  <SettingRow v-for="row in rows" :key="row.panel" :label="row.label" :hint="row.hint" :for-id="row.id" :saved="saved === keys[row.panel]" :error="errors[keys[row.panel]]">
    <GlassSlider :id="row.id" :label="row.label" :value="stored(row.panel)" @preview="move(row.panel, $event)" @save="emit('save', [{ key: keys[row.panel], value: $event }])" />
    <GlassPreview :panel="row.panel" :strength="live[row.panel]" />
  </SettingRow>
</template>
