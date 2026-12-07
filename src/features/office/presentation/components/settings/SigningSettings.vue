<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { SettingKey } from '@core/settings'
import type { SettingEdit } from '../../../model/settings'
import SettingSwitchRow from './SettingSwitchRow.vue'

/** Whether customers sign for a delivery on their own phone or computer. A client may answer otherwise on its page. */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()
const on = () => props.get('signing.clientSigns') !== false
</script>

<template>
  <SettingSwitchRow
    :label="t('businessSettings.own.clientSigns')"
    :hint="t('businessSettings.switches.clientSignsHint')"
    :on="on()"
    :saved="saved === 'signing.clientSigns'"
    :error="errors['signing.clientSigns']"
    @flip="emit('save', [{ key: 'signing.clientSigns', value: !on() }])"
  />
</template>
