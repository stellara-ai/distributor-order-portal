<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { fontFamilies, type Font, type Shape } from '@core/brandStyle'
import type { SettingKey } from '@core/settings'
import type { SettingEdit } from '../../../model/settings'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'

/**
 * Font and corners (owner, 2026-12-05): the business's font, each font's name shown in that font, and
 * the corners of its buttons and cards (fields keep the look's). A sample shows both; each saves on
 * tap and the whole app changes at once.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()

const chosen = <T extends string>(key: SettingKey, fallback: T) => (typeof props.get(key) === 'string' ? (props.get(key) as T) : fallback)
const save = (key: SettingKey, value: string) => emit('save', [{ key, value }])
const family = (font: Font) => (font === 'system' ? undefined : `"${fontFamilies[font]}", var(--look-font-sans)`)
</script>

<template>
  <!-- A heading, a line of text, a button and a card, in the font and corners being chosen. -->
  <div class="p-4" aria-hidden="true">
    <div class="space-y-3 rounded-lg bg-ground p-5">
      <p class="text-xl font-strong">{{ t('businessSettings.brand.typeSampleTitle') }}</p>
      <p class="text-muted">{{ t('businessSettings.brand.typeSampleText') }}</p>
      <div class="flex flex-wrap items-center gap-3">
        <span class="raised flex min-h-11 items-center rounded-lg bg-brand px-5 font-semibold text-on-brand">{{ t('businessSettings.brand.sampleMain') }}</span>
        <span class="ui-card flex min-h-11 items-center gap-2 rounded-xl px-3">
          <span class="size-6 rounded bg-brand" />
          <span class="h-2 w-16 rounded-full bg-ink" />
        </span>
      </div>
    </div>
  </div>
  <SettingRow :label="t('businessSettings.brand.shape')" :hint="t('businessSettings.brand.shapeHint')" :saved="saved === 'brand.shape'" :error="errors['brand.shape']">
    <SettingChoice
      :label="t('businessSettings.brand.shape')"
      :options="[
        { value: 'square', label: t('businessSettings.brand.shapes.square') },
        { value: 'rounded', label: t('businessSettings.brand.shapes.rounded') },
        { value: 'round', label: t('businessSettings.brand.shapes.round') },
      ]"
      :value="chosen<Shape>('brand.shape', 'rounded')"
      @choose="save('brand.shape', $event)"
    />
  </SettingRow>
  <SettingRow :label="t('businessSettings.brand.font')" :hint="t('businessSettings.brand.fontHint')" :saved="saved === 'brand.font'" :error="errors['brand.font']">
    <SettingChoice
      :label="t('businessSettings.brand.font')"
      :options="[
        { value: 'system', label: t('businessSettings.brand.fonts.system') },
        { value: 'inter', label: 'Inter', font: family('inter') },
        { value: 'nunito', label: 'Nunito Sans', font: family('nunito') },
        { value: 'figtree', label: 'Figtree', font: family('figtree') },
        { value: 'poppins', label: 'Poppins', font: family('poppins') },
        { value: 'serif', label: 'Source Serif', font: family('serif') },
      ]"
      :value="chosen<Font>('brand.font', 'system')"
      @choose="save('brand.font', $event)"
    />
  </SettingRow>
</template>
