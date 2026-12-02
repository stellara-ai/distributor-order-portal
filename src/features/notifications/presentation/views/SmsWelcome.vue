<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { consentWording, usPhone } from '@core/smsConsent'
import AsyncButton from '@/shared/AsyncButton.vue'
import { usePreferencesStore } from '@/shared/preferences'
import { useSetSmsConsent, useSmsConsentQuery } from '../../data/queries'

/**
 * Asked once, on a customer's first screen: may the business text them about their orders. The
 * number the office keeps for them is filled in. It goes for good once they answer (here or in
 * Preferences), and on this device when they say not now. Never in the way of ordering: a card
 * above the list, and nothing while it loads or when it cannot be read.
 */
const { t } = useI18n()
const preferences = usePreferencesStore()
const consent = useSmsConsentQuery()
const setConsent = useSetSmsConsent()

const shows = computed(() => consent.data.value !== undefined && !consent.data.value.answered && !preferences.smsAskClosed)
const typed = ref('')
watch(
  () => consent.data.value?.phone,
  (phone) => (typed.value = phone ? phone.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3') : ''),
  { immediate: true },
)
const problem = ref<'phone' | 'failed'>()
const wording = computed(() => consentWording('orders', preferences.locale, consent.data.value?.business ?? ''))

function agree() {
  problem.value = undefined
  const phone = usPhone(typed.value)
  if (!phone) return void (problem.value = 'phone')
  setConsent.mutate({ phone, kind: 'orders', granted: true, language: preferences.locale }, { onError: () => (problem.value = 'failed') })
}
</script>

<template>
  <section v-if="shows" class="ui-card mx-3 mt-2 rounded-lg p-4 max-sm:mx-1.5 sm:mx-0" :aria-label="t('notifications.sms.askTitle')">
    <h2 class="text-lg leading-tight font-strong">{{ t('notifications.sms.askTitle') }}</h2>
    <label class="mt-3 block">
      <span class="text-sm font-semibold">{{ t('notifications.sms.phone') }}</span>
      <input v-model="typed" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="40" class="mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base" :aria-invalid="problem === 'phone' || undefined" />
    </label>
    <p class="mt-2 text-sm text-muted [overflow-wrap:anywhere]">{{ wording }}</p>
    <p v-if="problem" class="mt-2 text-sm font-semibold text-problem" role="alert">{{ problem === 'phone' ? t('notifications.sms.badPhone') : t('notifications.sms.failed') }}</p>
    <div class="mt-3 flex gap-2">
      <button type="button" class="pressable min-h-12 flex-1 rounded-lg border border-key-edge bg-key px-3 font-semibold active:bg-tap" @click="preferences.smsAskClosed = true">
        {{ t('notifications.sms.notNow') }}
      </button>
      <AsyncButton
        class="raised pressable flex min-h-12 flex-1 items-center justify-center rounded-lg bg-brand px-3 font-semibold text-on-brand active:bg-brand-press"
        :busy="setConsent.isPending.value"
        :label="t('notifications.sms.yes')"
        :busy-label="t('common.saving')"
        @click="agree"
      />
    </div>
  </section>
</template>
