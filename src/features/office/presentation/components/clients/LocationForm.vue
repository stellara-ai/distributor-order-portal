<script setup lang="ts">
import { ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { CheckedAddress } from '@core/address'
import type { AddressFinder } from '../../../model/addressFinder'
import type { ClientLocation } from '../../../model/clients'
import AddressField from '../address/AddressField.vue'
import SettingChoice from '../settings/SettingChoice.vue'
import PriceListChoice from './PriceListChoice.vue'

/**
 * Making a location of a client, or changing one: its name and address, the phone and email the
 * office calls it on, the emails that also hear of its orders (one per line), and whether it is active.
 * A form of its own page: the page's bar holds Save, which submits it by its id.
 */
const props = defineProps<{ location?: ClientLocation; id: string; error?: string; lists?: { id: string; name: string }[]; finder: AddressFinder }>()
const emit = defineEmits<{
  save: [location: { id?: string; name: string; address: string[]; addressPlace: CheckedAddress | null; active: boolean; phone: string; email: string; notify: string[] }, priceListId: string | null]
  /** The address is being checked before saving: the page's Save waits with it. */
  checking: [busy: boolean]
}>()
const { t } = useI18n()
const addressField = useTemplateRef('addressField')
/** While the address is checked, before saving. */
const checking = ref(false)

const editing = ref<string>()
const name = ref('')
const address = ref<string[]>([])
const place = ref<CheckedAddress | null>(null)
/** A fresh address field for each opening. */
const opened = ref(0)
const phone = ref('')
const email = ref('')
const notify = ref('')
const active = ref(true)
/** Its own price list; null: its client's. */
const priceListId = ref<string | null>(null)

function fill(location?: ClientLocation) {
  editing.value = location?.id
  name.value = location?.name ?? ''
  address.value = location?.address ?? []
  place.value = location?.addressPlace ?? null
  opened.value += 1
  phone.value = location?.phone ?? ''
  email.value = location?.email ?? ''
  notify.value = (location?.notify ?? []).join('\n')
  active.value = location?.active ?? true
  priceListId.value = location?.priceListId ?? null
}
watch(() => props.location?.id, () => fill(props.location), { immediate: true })
watch(checking, (busy) => emit('checking', busy))

async function submit() {
  checking.value = true
  const checked = await addressField.value?.confirm().finally(() => (checking.value = false))
  if (checked === null) return
  if (checked) {
    address.value = checked.lines
    place.value = checked.place
  }
  const listed = notify.value.split(/[\n,;]+/).map((item) => item.trim()).filter(Boolean)
  emit('save', { ...(editing.value ? { id: editing.value } : {}), name: name.value, address: address.value, addressPlace: place.value, active: active.value, phone: phone.value, email: email.value, notify: listed }, priceListId.value)
}
const field = 'mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base'
</script>

<template>
  <form :id="id" class="space-y-4" @submit.prevent="submit">
      <label class="block">
        <span class="font-semibold">{{ t('businessSettings.clients.name') }}</span>
        <input v-model="name" :class="field" maxlength="120" required autocomplete="off" autocapitalize="words" />
      </label>
      <AddressField ref="addressField" :key="opened" :label="t('businessSettings.clients.address')" :lines="address" :place="place" :finder="finder" @change="(lines, checked) => ((address = lines), (place = checked))" />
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
  </form>
</template>
