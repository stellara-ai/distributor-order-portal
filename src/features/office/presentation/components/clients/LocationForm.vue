<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import type { ClientLocation } from '../../../model/clients'
import SettingChoice from '../settings/SettingChoice.vue'
import PriceListChoice from './PriceListChoice.vue'

/**
 * Making a location of a client, or changing one: its name and address, the phone and email the
 * office calls it on, the emails that also hear of its orders (one per line), and whether it is active.
 */
defineProps<{ saving: boolean; error?: string; lists?: { id: string; name: string }[] }>()
const emit = defineEmits<{ save: [location: { id?: string; name: string; address: string[]; active: boolean; phone: string; email: string; notify: string[] }, priceListId: string | null] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')

const editing = ref<string>()
const name = ref('')
const address = ref(['', '', ''])
const phone = ref('')
const email = ref('')
const notify = ref('')
const active = ref(true)
/** Its own price list; null: its client's. */
const priceListId = ref<string | null>(null)

function open(location?: ClientLocation) {
  editing.value = location?.id
  name.value = location?.name ?? ''
  address.value = [0, 1, 2].map((index) => location?.address[index] ?? '')
  phone.value = location?.phone ?? ''
  email.value = location?.email ?? ''
  notify.value = (location?.notify ?? []).join('\n')
  active.value = location?.active ?? true
  priceListId.value = location?.priceListId ?? null
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

function submit() {
  const listed = notify.value.split(/[\n,;]+/).map((item) => item.trim()).filter(Boolean)
  emit('save', { ...(editing.value ? { id: editing.value } : {}), name: name.value, address: address.value, active: active.value, phone: phone.value, email: email.value, notify: listed }, priceListId.value)
}
const field = 'mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base'
</script>

<template>
  <SheetDialog ref="sheet" :title="editing ? t('businessSettings.clients.locationEdit') : t('businessSettings.clients.locationNew')">
    <form class="space-y-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]" @submit.prevent="submit">
      <label class="block">
        <span class="font-semibold">{{ t('businessSettings.clients.name') }}</span>
        <input v-model="name" :class="field" maxlength="120" required autocomplete="off" autocapitalize="words" />
      </label>
      <fieldset>
        <legend class="font-semibold">{{ t('businessSettings.clients.address') }}</legend>
        <input v-for="(_, index) in address" :key="index" v-model="address[index]" :class="field" maxlength="120" autocomplete="off" :aria-label="t('businessSettings.clients.line', { n: index + 1 })" />
      </fieldset>
      <div>
        <p class="text-sm text-muted">{{ t('businessSettings.clients.contactHint') }}</p>
        <label class="mt-2 block">
          <span class="font-semibold">{{ t('businessSettings.clients.phone') }}</span>
          <input v-model="phone" type="tel" inputmode="tel" :class="field" maxlength="40" autocomplete="off" />
        </label>
        <label class="mt-3 block">
          <span class="font-semibold">{{ t('businessSettings.clients.email') }}</span>
          <input v-model="email" type="email" inputmode="email" :class="field" maxlength="254" autocomplete="off" />
        </label>
      </div>
      <label class="block">
        <span class="font-semibold">{{ t('businessSettings.clients.notify') }}</span>
        <span class="block text-sm text-muted">{{ t('businessSettings.clients.notifyHint') }}</span>
        <textarea v-model="notify" rows="3" class="mt-1 w-full rounded-lg border border-edge bg-chosen px-3 py-2 text-base" autocomplete="off" inputmode="email" />
      </label>
      <PriceListChoice v-if="lists && lists.length > 1" :lists="lists" :value="priceListId" for-location @choose="priceListId = $event" />
      <SettingChoice
        v-if="editing"
        :label="t('businessSettings.clients.active')"
        :options="[
          { value: 'yes', label: t('businessSettings.clients.active') },
          { value: 'no', label: t('businessSettings.clients.inactive') },
        ]"
        :value="active ? 'yes' : 'no'"
        @choose="active = $event === 'yes'"
      />
      <p v-if="error" class="text-sm font-semibold text-problem" role="alert">{{ error }}</p>
      <AsyncButton type="submit" class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60" :busy="saving" :label="t('businessSettings.clients.save')" :busy-label="t('common.saving')" />
      <!-- A location already saved also has its own settings, each saved as it is tapped. -->
      <slot v-if="editing" name="settings" />
    </form>
  </SheetDialog>
</template>
