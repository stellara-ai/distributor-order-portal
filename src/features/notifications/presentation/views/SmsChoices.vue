<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { usPhone } from '@core/phone'
import { consentWording, type SmsConsentKind, smsConsentKinds } from '@core/smsConsent'
import PhoneField from '@/shared/PhoneField.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useRegion } from '@/shared/region'
import ToggleSwitch from '@/shared/ToggleSwitch.vue'
import { usePreferencesStore } from '@/shared/preferences'
import { useSetSmsConsent, useSmsConsentQuery } from '../../data/queries'

/**
 * Agreeing to text messages from the business, in Preferences: the number they go to, and one
 * switch per kind, off until the person turns it on. The words under each switch are the ones kept
 * with the answer, built from the business's name (`@core/smsConsent`), so screen and record match.
 */
const { t } = useI18n()
const preferences = usePreferencesStore()
const consent = useSmsConsentQuery()
const setConsent = useSetSmsConsent()
const { region, retry } = useRegion(consent)

const typed = ref('')
watch(
  () => consent.data.value?.phone,
  (phone) => (typed.value = phone ?? ''),
  { immediate: true },
)
const phone = computed(() => usPhone(typed.value))
const problem = ref<'phone' | 'failed'>()

const labels: Record<SmsConsentKind, () => string> = { orders: () => t('notifications.sms.orders'), marketing: () => t('notifications.sms.marketing') }
const wording = (kind: SmsConsentKind) => consentWording(kind, preferences.locale, consent.data.value?.business ?? '')
/** A switch stands for the number on screen: another number typed has agreed to nothing yet. */
const isOn = (kind: SmsConsentKind) => consent.data.value?.phone === phone.value && (consent.data.value?.[kind] ?? false)

function flip(kind: SmsConsentKind) {
  problem.value = undefined
  if (!phone.value) {
    problem.value = 'phone'
    return
  }
  setConsent.mutate({ phone: phone.value, kind, granted: !isOn(kind), language: preferences.locale }, { onError: () => (problem.value = 'failed') })
}
</script>

<template>
  <fieldset>
    <legend class="quiet-label">{{ t('notifications.sms.title') }}</legend>
    <AsyncRegion :region="region" shape="rows" :count="2" @retry="retry">
      <label class="mt-2 block">
        <span class="text-sm font-semibold">{{ t('notifications.sms.phone') }}</span>
        <PhoneField v-model="typed" class="mt-1" autocomplete="tel-national" :invalid="problem === 'phone'" />
      </label>
      <ul class="mt-2 divide-y divide-line">
        <li v-for="kind in smsConsentKinds" :key="kind">
          <ToggleSwitch :label="labels[kind]()" :hint="wording(kind)" :on="isOn(kind)" :disabled="setConsent.isPending.value" flush @flip="flip(kind)" />
        </li>
      </ul>
      <p v-if="problem === 'failed'" class="mt-1 text-sm font-semibold text-problem" role="alert">{{ t('notifications.choices.failed') }}</p>
    </AsyncRegion>
  </fieldset>
</template>
