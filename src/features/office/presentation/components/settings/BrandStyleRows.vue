<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { fontFamilies, type Font, type Shape } from '@core/brandStyle'
import type { NeutralTone } from '@core/neutrals'
import type { SettingKey } from '@core/settings'
import type { SettingEdit } from '../../../model/settings'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'

/**
 * The rest of the business's look past its colors (owner, 2026-12-05): how its greys lean, the shape
 * of its corners and its font. Each saves on tap and the whole app changes at once, so the choice
 * is seen where it lands; each font's name is shown in that font.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()

const chosen = <T extends string>(key: SettingKey, fallback: T) => (typeof props.get(key) === 'string' ? (props.get(key) as T) : fallback)
const save = (key: SettingKey, value: string) => emit('save', [{ key, value }])
const family = (font: Font) => (font === 'system' ? undefined : `"${fontFamilies[font]}", var(--look-font-sans)`)
</script>

<template>
  <SettingRow :label="t('businessSettings.brand.neutral')" :hint="t('businessSettings.brand.neutralHint')" :saved="saved === 'brand.neutral'" :error="errors['brand.neutral']">
    <SettingChoice
      :label="t('businessSettings.brand.neutral')"
      :options="[
        { value: 'auto', label: t('businessSettings.brand.neutrals.auto') },
        { value: 'plain', label: t('businessSettings.brand.neutrals.plain') },
        { value: 'warm', label: t('businessSettings.brand.neutrals.warm') },
        { value: 'cool', label: t('businessSettings.brand.neutrals.cool') },
      ]"
      :value="chosen<NeutralTone>('brand.neutral', 'auto')"
      @choose="save('brand.neutral', $event)"
    />
  </SettingRow>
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
