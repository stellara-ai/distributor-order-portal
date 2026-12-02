<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { consentWording, type SmsConsentKind, smsConsentKinds, usPhone } from '@core/smsConsent'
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

/** As a person reads it: (786) 555-0142. */
const shown = (phone: string | undefined) => (phone ? phone.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3') : '')
const typed = ref('')
watch(
  () => consent.data.value?.phone,
  (phone) => (typed.value = shown(phone)),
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
        <input v-model="typed" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="40" class="mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base" :aria-invalid="problem === 'phone' || undefined" />
      </label>
      <p v-if="problem === 'phone'" class="mt-1 text-sm font-semibold text-problem" role="alert">{{ t('notifications.sms.badPhone') }}</p>
      <ul class="mt-2 divide-y divide-line">
        <li v-for="kind in smsConsentKinds" :key="kind">
          <ToggleSwitch :label="labels[kind]()" :hint="wording(kind)" :on="isOn(kind)" :disabled="setConsent.isPending.value" flush @flip="flip(kind)" />
        </li>
      </ul>
      <p v-if="problem === 'failed'" class="mt-1 text-sm font-semibold text-problem" role="alert">{{ t('notifications.choices.failed') }}</p>
    </AsyncRegion>
  </fieldset>
</template>
