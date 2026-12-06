<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { SettingKey } from '@core/settings'
import { type FieldStyle, fieldStyles, type Surfaces } from '@core/surfaces'
import type { SettingEdit } from '../../../model/settings'
import SampleStates from './SampleStates.vue'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'

/**
 * Text fields (owner, 2026-12-05): every field outlined, filled or underlined, through the one field
 * style (`.ui-field`). A sample shows it at rest, being typed in (the ring every focused field has)
 * and with a mistake (its red line). Its corners stay the look's, whatever the business's corners.
 * It saves on tap and the whole app (`try`) changes at once.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]]; try: [surfaces: Surfaces] }>()
const { t } = useI18n()

const style = computed<FieldStyle>(() => fieldStyles.find((one) => one === props.get('brand.fieldStyle')) ?? 'outlined')
const options = computed(() => [
  { value: 'outlined' as const, label: t('businessSettings.brand.fieldStyles.outlined') },
  { value: 'filled' as const, label: t('businessSettings.brand.fieldStyles.filled') },
  { value: 'underlined' as const, label: t('businessSettings.brand.fieldStyles.underlined') },
])
const state = ref<'rest' | 'typing' | 'mistake'>('rest')
const states = computed(() => [
  { value: 'rest' as const, label: t('businessSettings.brand.states.rest') },
  { value: 'typing' as const, label: t('businessSettings.brand.states.typing') },
  { value: 'mistake' as const, label: t('businessSettings.brand.states.mistake') },
])

function choose(value: FieldStyle) {
  emit('try', { fieldStyle: value })
  emit('save', [{ key: 'brand.fieldStyle', value }])
}
</script>

<template>
  <div class="space-y-3 p-4">
    <SampleStates v-model="state" :label="t('businessSettings.brand.states.label')" :states="states" />
    <div class="rounded-lg bg-ground p-5" aria-hidden="true">
      <p class="quiet-label">{{ t('businessSettings.brand.fieldSample') }}</p>
      <div
        class="ui-field mt-1 flex h-12 max-w-72 items-center px-3"
        :class="{ 'outline-3 outline-offset-2 outline-brand-text': state === 'typing', 'border-problem': state === 'mistake' }"
      >
        {{ t('businessSettings.brand.fieldValue') }}
      </div>
      <p v-if="state === 'mistake'" class="mt-1 text-sm font-semibold text-problem">{{ t('businessSettings.brand.fieldMistake') }}</p>
    </div>
  </div>
  <SettingRow :label="t('businessSettings.brand.fieldStyle')" :hint="t('businessSettings.brand.fieldStyleHint')" :saved="saved === 'brand.fieldStyle'" :error="errors['brand.fieldStyle']">
    <SettingChoice :label="t('businessSettings.brand.fieldStyle')" :options="options" :value="style" @choose="choose" />
  </SettingRow>
</template>
