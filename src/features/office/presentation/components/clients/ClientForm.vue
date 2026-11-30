<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import type { ClientDetail } from '../../../model/clients'
import SettingChoice from '../settings/SettingChoice.vue'

/** Making a client, or changing one: its name, billing address, the language its invoices come in, and whether it is active. */
defineProps<{ saving: boolean; error?: string }>()
const emit = defineEmits<{ save: [client: { id?: string; name: string; billingAddress: string[]; language: 'en' | 'es' | null; active: boolean }] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')

const editing = ref<string>()
const name = ref('')
const billing = ref(['', '', ''])
/** '' stands for the business's own language. */
const language = ref<'' | 'en' | 'es'>('')
const active = ref(true)

function open(client?: ClientDetail['client']) {
  editing.value = client?.id
  name.value = client?.name ?? ''
  billing.value = [0, 1, 2].map((index) => client?.billingAddress[index] ?? '')
  language.value = client?.language ?? ''
  active.value = client?.active ?? true
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

function submit() {
  emit('save', { ...(editing.value ? { id: editing.value } : {}), name: name.value, billingAddress: billing.value, language: language.value || null, active: active.value })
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
      <fieldset>
        <legend class="font-semibold">{{ t('businessSettings.clients.billing') }}</legend>
        <input v-for="(_, index) in billing" :key="index" v-model="billing[index]" :class="field" maxlength="120" autocomplete="off" :aria-label="t('businessSettings.clients.line', { n: index + 1 })" />
      </fieldset>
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
      <AsyncButton type="submit" class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60" :busy="saving" :label="t('businessSettings.clients.save')" :busy-label="t('common.saving')" />
    </form>
  </SheetDialog>
</template>
