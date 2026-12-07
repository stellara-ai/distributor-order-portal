<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import ToggleSwitch from '@/shared/ToggleSwitch.vue'
import type { BillingContact, BillingContactDraft } from '../../../model/payments'

/** One billing contact, new or changed: a name if wanted, the email, and whether it gets statements and receipts. Removing one is here too. */
defineProps<{ saving: boolean; error?: string }>()
const emit = defineEmits<{ save: [contact: BillingContactDraft]; remove: [id: string] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')

const editing = ref<string>()
const name = ref('')
const email = ref('')
const statements = ref(true)
const receipts = ref(true)
const missing = ref(false)

function open(contact?: BillingContact) {
  editing.value = contact?.id
  name.value = contact?.name ?? ''
  email.value = contact?.email ?? ''
  statements.value = contact?.receivesStatements ?? true
  receipts.value = contact?.receivesReceipts ?? true
  missing.value = false
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

function submit() {
  if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) {
    missing.value = true
    return
  }
  const named = name.value.trim()
  emit('save', { ...(editing.value ? { id: editing.value } : {}), ...(named ? { name: named } : {}), email: email.value.trim(), receivesStatements: statements.value, receivesReceipts: receipts.value })
}
const field = 'mt-1 h-12 w-full ui-field px-3 text-base'
</script>

<template>
  <SheetDialog ref="sheet" :title="editing ? t('office.clientMoney.editContact') : t('office.clientMoney.addContact')">
    <form class="space-y-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]" novalidate @submit.prevent="submit">
      <label class="block">
        <span class="font-semibold">{{ t('office.clientMoney.email') }}</span>
        <input v-model="email" type="email" inputmode="email" :class="field" maxlength="254" autocomplete="off" autocapitalize="none" :aria-invalid="missing || undefined" @input="missing = false" />
      </label>
      <label class="block">
        <span class="font-semibold">{{ t('office.clientMoney.name') }}</span>
        <input v-model="name" :class="field" maxlength="120" :placeholder="t('office.clientMoney.namePlaceholder')" autocomplete="off" autocapitalize="words" />
      </label>
      <div class="-mx-1">
        <ToggleSwitch :label="t('office.clientMoney.statements')" :hint="t('office.clientMoney.statementsHint')" :on="statements" @flip="statements = !statements" />
        <ToggleSwitch :label="t('office.clientMoney.receipts')" :hint="t('office.clientMoney.receiptsHint')" :on="receipts" @flip="receipts = !receipts" />
      </div>
      <p v-if="missing || error" class="text-sm font-semibold text-problem" role="alert">{{ missing ? t('office.clientMoney.badEmail') : error }}</p>
      <AsyncButton type="submit" class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60" :busy="saving" :label="t('office.clientMoney.save')" :busy-label="t('common.saving')" />
      <button v-if="editing" type="button" class="pressable min-h-12 w-full rounded-lg font-semibold text-problem active:bg-tap" :disabled="saving" @click="editing && emit('remove', editing)">
        {{ t('office.clientMoney.remove') }}
      </button>
    </form>
  </SheetDialog>
</template>
