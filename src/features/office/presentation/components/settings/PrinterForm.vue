<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import type { PrinterEdit, PrinterEntry } from '../../../model/settings'

/** Adding a printer, or changing one: its name, the address invoices are emailed to, and whether it is the default. */
const emit = defineEmits<{ save: [printer: PrinterEdit]; remove: [id: string] }>()
defineProps<{ saving: boolean; error?: string }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')

/** Removing takes a second tap, so a slip never removes anything. */
const removing = ref(false)
const editing = ref<PrinterEntry>()
const name = ref('')
const email = ref('')
const isDefault = ref(false)

function open(printer?: PrinterEntry) {
  editing.value = printer
  removing.value = false
  name.value = printer?.name ?? ''
  email.value = printer?.email ?? ''
  isDefault.value = printer?.isDefault ?? false
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

const field = 'mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base'
</script>

<template>
  <SheetDialog ref="sheet" :title="editing ? t('businessSettings.printers.edit') : t('businessSettings.printers.add')">
    <form class="space-y-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]" @submit.prevent="emit('save', { ...(editing ? { id: editing.id } : {}), name, email, isDefault })">
      <label class="block">
        <span class="font-semibold">{{ t('businessSettings.printers.name') }}</span>
        <input v-model="name" :class="field" maxlength="40" required autocomplete="off" />
      </label>
      <label class="block">
        <span class="font-semibold">{{ t('businessSettings.printers.email') }}</span>
        <span class="block text-sm text-muted">{{ t('businessSettings.printers.emailHint') }}</span>
        <input v-model="email" type="email" inputmode="email" :class="field" maxlength="254" required autocomplete="off" />
      </label>
      <label class="flex min-h-12 items-center gap-3">
        <input v-model="isDefault" type="checkbox" class="size-5 accent-[var(--brand-primary)]" :disabled="editing?.isDefault" />
        <span>{{ t('businessSettings.printers.makeDefault') }}</span>
      </label>
      <p v-if="error" class="text-sm font-semibold text-problem" role="alert">{{ error }}</p>
      <AsyncButton
        type="submit"
        class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60"
        :busy="saving"
        :label="t('businessSettings.printers.save')"
        :busy-label="t('common.saving')"
      />
      <button v-if="editing" type="button" class="pressable min-h-11 w-full rounded-lg font-semibold text-problem active:bg-problem-tint" :disabled="saving" @click="removing ? emit('remove', editing.id) : (removing = true)">
        {{ removing ? t('businessSettings.removeAgain') : t('businessSettings.printers.remove') }}
      </button>
    </form>
  </SheetDialog>
</template>
