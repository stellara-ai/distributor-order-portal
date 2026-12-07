<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { SettingKey } from '@core/settings'
import type { SettingEdit } from '../../../model/settings'
import SettingSwitchRow from './SettingSwitchRow.vue'

/** Whether drivers may invoice: it gives the ready-made Driver role Invoice, or takes it away (Roles shows the same). */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()
const on = () => props.get('drivers.mayInvoice') !== false
</script>

<template>
  <SettingSwitchRow
    :label="t('businessSettings.switches.mayInvoice')"
    :hint="t('businessSettings.switches.mayInvoiceHint')"
    :on="on()"
    :saved="saved === 'drivers.mayInvoice'"
    :error="errors['drivers.mayInvoice']"
    @flip="emit('save', [{ key: 'drivers.mayInvoice', value: !on() }])"
  />
</template>
