<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import type { CheckedAddress } from '@core/address'
import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import type { AddressFinder } from '../../../model/addressFinder'
import type { ClientDetail } from '../../../model/clients'
import AddressField from '../address/AddressField.vue'
import SettingChoice from '../settings/SettingChoice.vue'

/** Making a client, or changing one: its name, billing address, the language its invoices come in, and whether it is active. */
defineProps<{ saving: boolean; error?: string; finder: AddressFinder }>()
const emit = defineEmits<{ save: [client: { id?: string; name: string; billingAddress: string[]; billingPlace: CheckedAddress | null; language: 'en' | 'es' | null; active: boolean }] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const addressField = useTemplateRef('addressField')
/** While the address is checked, before saving. */
const checking = ref(false)

const editing = ref<string>()
const name = ref('')
const billing = ref<string[]>([])
const place = ref<CheckedAddress | null>(null)
/** A fresh address field for each opening. */
const opened = ref(0)
/** '' stands for the business's own language. */
const language = ref<'' | 'en' | 'es'>('')
const active = ref(true)

function open(client?: ClientDetail['client']) {
  editing.value = client?.id
  name.value = client?.name ?? ''
  billing.value = client?.billingAddress ?? []
  place.value = client?.billingPlace ?? null
  opened.value += 1
  language.value = client?.language ?? ''
  active.value = client?.active ?? true
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

async function submit() {
  checking.value = true
  const checked = await addressField.value?.confirm().finally(() => (checking.value = false))
  if (checked === null) return
  if (checked) {
    billing.value = checked.lines
    place.value = checked.place
  }
  emit('save', { ...(editing.value ? { id: editing.value } : {}), name: name.value, billingAddress: billing.value, billingPlace: place.value, language: language.value || null, active: active.value })
}
const field = 'mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base'
</script>

<template>
  <SheetDialog ref="sheet" :title="editing ? t('businessSettings.clients.editTitle') : t('businessSettings.clients.newTitle')">
    <form class="space-y-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]" @submit.prevent="submit">
      <label class="block">
        <span class="font-semibold">{{ t('businessSettings.clients.name') }}</span>
        <input v-model="name" :class="field" maxlength="120" required autocomplete="off" autocapitalize="words" />
      </label>
      <AddressField ref="addressField" :key="opened" :label="t('businessSettings.clients.billing')" :lines="billing" :place="place" :finder="finder" @change="(lines, checked) => ((billing = lines), (place = checked))" />
      <div>
        <p class="mb-1 font-semibold">{{ t('businessSettings.clients.language') }}</p>
        <SettingChoice
          :label="t('businessSettings.clients.language')"
          :options="[
            { value: '', label: t('businessSettings.clients.languageDefault') },
            { value: 'en', label: 'English' },
            { value: 'es', label: 'Español' },
          ]"
          :value="language"
          @choose="language = $event"
        />
      </div>
      <div v-if="editing">
        <SettingChoice
          :label="t('businessSettings.clients.active')"
          :options="[
            { value: 'yes', label: t('businessSettings.clients.active') },
            { value: 'no', label: t('businessSettings.clients.inactive') },
          ]"
          :value="active ? 'yes' : 'no'"
          @choose="active = $event === 'yes'"
        />
      </div>
      <p v-if="error" class="text-sm font-semibold text-problem" role="alert">{{ error }}</p>
      <AsyncButton type="submit" class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60" :busy="saving || checking" :label="t('businessSettings.clients.save')" :busy-label="t('common.saving')" />
    </form>
  </SheetDialog>
</template>
