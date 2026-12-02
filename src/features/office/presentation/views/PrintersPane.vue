<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import type { SettingKey } from '@core/settings'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useRegion } from '@/shared/region'
import { isNotAllowed } from '@/shared/notAllowed'
import { usePrinterEntriesQuery, useTeamChange } from '../../data/queries'
import type { PrinterEdit, SettingEdit } from '../../model/settings'
import PrinterForm from '../components/settings/PrinterForm.vue'
import SettingChoice from '../components/settings/SettingChoice.vue'
import SettingRow from '../components/settings/SettingRow.vue'
import { vListKeys } from '@/shared/listKeys'

/** The printers invoices are emailed to, which one is the default, and whether each invoice prints by itself when issued. */
defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()
const printers = usePrinterEntriesQuery()
const { region, retry } = useRegion(printers)
const change = useTeamChange()
const form = useTemplateRef('form')
const error = ref<string>()

function done() {
  error.value = undefined
  form.value?.close()
}
function save(printer: PrinterEdit) {
  change.mutate({ kind: 'printer', printer }, { onSuccess: done, onError: (failure) => (error.value = isNotAllowed(failure) ? t('common.notAllowed') : t('businessSettings.errors.notSaved')) })
}
function remove(id: string) {
  change.mutate({ kind: 'removePrinter', id }, { onSuccess: done, onError: (failure) => (error.value = isNotAllowed(failure) ? t('common.notAllowed') : t('businessSettings.errors.notSaved')) })
}
</script>

<template>
  <div>
    <div class="divide-y divide-line">
      <SettingRow :label="t('businessSettings.printers.automatic')" :hint="t('businessSettings.printers.automaticHint')" :saved="saved === 'printers.automatic'">
        <SettingChoice
          :label="t('businessSettings.printers.automatic')"
          :options="[
            { value: 'on', label: t('businessSettings.on') },
            { value: 'off', label: t('businessSettings.off') },
          ]"
          :value="get('printers.automatic') ? 'on' : 'off'"
          @choose="emit('save', [{ key: 'printers.automatic', value: $event === 'on' }])"
        />
      </SettingRow>
    </div>
    <div class="border-t border-line px-4 py-3.5">
      <p class="font-semibold">{{ t('businessSettings.printers.title') }}</p>
      <AsyncRegion class="mt-2" :region="region" :count="2" @retry="retry">
      <p v-if="(printers.data.value ?? []).length === 0" class="mt-1 text-muted">{{ t('businessSettings.printers.none') }}</p>
      <ul v-list-keys v-else class="mt-2 divide-y divide-line rounded-lg border border-line">
        <li v-for="printer in printers.data.value" :key="printer.id">
          <button type="button" class="pressable flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-well active:bg-tap" @click="(error = undefined), form?.open(printer)">
            <AppIcon name="printer" :size="20" class="text-muted" />
            <span class="min-w-0 flex-1">
              <span class="block font-semibold [overflow-wrap:anywhere]">{{ printer.name }}</span>
              <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ printer.email }}</span>
            </span>
            <span v-if="printer.isDefault" class="shrink-0 rounded-md bg-ok-tint px-2 py-0.5 text-sm font-semibold text-ok">{{ t('businessSettings.printers.default') }}</span>
            <AppIcon name="chevron-right" :size="18" class="shrink-0 text-muted" />
          </button>
        </li>
      </ul>
      </AsyncRegion>
      <button type="button" class="raised pressable mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-key-edge bg-key font-semibold active:bg-tap" @click="(error = undefined), form?.open()">
        <AppIcon name="plus" :size="20" />{{ t('businessSettings.printers.add') }}
      </button>
    </div>
    <PrinterForm ref="form" :saving="change.isPending.value" :error="error" @save="save" @remove="remove" />
  </div>
</template>
