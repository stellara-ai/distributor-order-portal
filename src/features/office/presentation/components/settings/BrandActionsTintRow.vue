<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { SettingKey } from '@core/settings'
import { type ActionTint, actionTintOf, type Surfaces } from '@core/surfaces'
import type { SettingEdit } from '../../../model/settings'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'

/**
 * The Action Center's tint (owner, 2026-12-06): Auto (as the app), Light, or Dark glass. It saves on
 * tap and the whole app (`try`) changes at once, so opening Actions shows it.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]]; try: [surfaces: Surfaces] }>()
const { t } = useI18n()

const tint = computed(() => actionTintOf({ actionsTint: props.get('brand.actionsTint') }))
const options = computed(() => [
  { value: 'auto' as const, label: t('businessSettings.brand.actionsTints.auto') },
  { value: 'light' as const, label: t('businessSettings.brand.actionsTints.light') },
  { value: 'dark' as const, label: t('businessSettings.brand.actionsTints.dark') },
])

function choose(value: ActionTint) {
  emit('try', { actionsTint: value })
  emit('save', [{ key: 'brand.actionsTint', value }])
}
</script>

<template>
  <SettingRow :label="t('businessSettings.brand.actionsTint')" :hint="t('businessSettings.brand.actionsTintHint')" :saved="saved === 'brand.actionsTint'" :error="errors['brand.actionsTint']">
    <SettingChoice :label="t('businessSettings.brand.actionsTint')" :options="options" :value="tint" @choose="choose" />
  </SettingRow>
</template>
