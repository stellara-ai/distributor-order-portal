<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { RefusedError } from '@core/orderInput'
import { consentWording, type SmsConsentKind, smsConsentKinds, usPhone } from '@core/smsConsent'
import AsyncButton from '@/shared/AsyncButton.vue'
import { useBusinessBrand } from '@/shared/barMark'
import { pageWordmark } from '@/shared/brand'
import type { AppLocale } from '@/shared/i18n'
import { usePageTitle } from '@/shared/pageTitle'
import { usePreferencesStore } from '@/shared/preferences'
import { useOptInBusinessQuery, useSendOptIn } from '../../data/queries'

/**
 * The public page where anyone agrees to text messages from the business whose address it is on,
 * as carriers require before a business may text: the number, one box per kind, never ticked in
 * advance, and the Privacy Policy and Terms. The words beside each box are the ones kept with the
 * answer (`@core/smsConsent`), built from the business's name, so the page and the record match.
 */
const { t } = useI18n()
const preferences = usePreferencesStore()
const front = useOptInBusinessQuery()
useBusinessBrand(() => front.data.value ?? undefined)
const wordmark = computed(() => pageWordmark(front.data.value ?? undefined, preferences.theme))
usePageTitle(() => t('notifications.sms.pageTitle'))
const send = useSendOptIn()

const typed = ref('')
const ticked = ref<Record<SmsConsentKind, boolean>>({ orders: false, marketing: false })
const problem = ref<'phone' | 'none' | 'tooMany' | 'failed'>()
const done = ref(false)

const business = computed(() => front.data.value?.name ?? '')
const wording = (kind: SmsConsentKind) => consentWording(kind, preferences.locale, business.value)

function submit() {
  problem.value = undefined
  const phone = usPhone(typed.value)
  if (!phone) return void (problem.value = 'phone')
  if (!ticked.value.orders && !ticked.value.marketing) return void (problem.value = 'none')
  send.mutate(
    { phone, ...ticked.value, language: preferences.locale },
    {
      onSuccess: () => (done.value = true),
      onError: (error) => (problem.value = error instanceof RefusedError && error.refusal === 'too_many' ? 'tooMany' : error instanceof RefusedError && error.refusal === 'invalid' ? 'phone' : 'failed'),
    },
  )
}

const problems = computed(() => ({ phone: t('notifications.sms.badPhone'), none: t('notifications.sms.tickOne'), tooMany: t('notifications.sms.tooMany'), failed: t('notifications.sms.failed') }))
const languages: { value: AppLocale; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
]
</script>

<template>
  <main class="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
    <div class="mb-6 flex min-h-12 items-center justify-center">
      <template v-if="front.data.value">
        <img v-if="wordmark" :src="wordmark" :alt="front.data.value.name" class="h-12 w-auto max-w-64 object-contain" />
        <p v-else class="text-center text-2xl leading-tight font-bold text-brand-text [overflow-wrap:anywhere]">{{ front.data.value.name }}</p>
      </template>
    </div>
    <div v-if="front.data.value === null" class="ui-card rounded-lg p-6 max-sm:p-5">
      <p>{{ t('notifications.sms.noBusiness') }}</p>
    </div>
    <div v-else-if="done" class="ui-card rounded-lg p-6 max-sm:p-5" role="status">
      <h1 class="mb-2 text-2xl leading-tight font-strong">{{ t('notifications.sms.doneTitle') }}</h1>
      <p>{{ t('notifications.sms.done', { business }) }}</p>
    </div>
    <form v-else class="ui-card rounded-lg p-6 max-sm:p-5" novalidate @submit.prevent="submit">
      <h1 class="mb-2 text-2xl leading-tight font-strong">{{ t('notifications.sms.pageTitle') }}</h1>
      <p class="mb-4 text-muted">{{ t('notifications.sms.intro', { business }) }}</p>
      <label class="block">
        <span class="text-sm font-semibold">{{ t('notifications.sms.phone') }}</span>
        <input v-model="typed" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="40" class="mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base" :aria-invalid="problem === 'phone' || undefined" />
      </label>
      <!-- Carriers require a box the person ticks themselves, never ticked in advance. -->
      <label v-for="kind in smsConsentKinds" :key="kind" class="mt-3 flex min-h-11 cursor-pointer items-start gap-3 rounded-lg py-2 active:bg-tap">
        <input v-model="ticked[kind]" type="checkbox" class="mt-0.5 size-6 shrink-0 accent-brand" />
        <span class="text-sm [overflow-wrap:anywhere]">{{ wording(kind) }}</span>
      </label>
      <p v-if="problem" class="mt-3 text-sm font-semibold text-problem" role="alert">{{ problems[problem] }}</p>
      <AsyncButton type="submit" class="raised pressable mt-4 flex min-h-13 w-full items-center justify-center rounded-lg bg-brand px-4 text-base font-normal hc:font-semibold text-on-brand active:bg-brand-press disabled:bg-well disabled:text-faint" :busy="send.isPending.value" :disabled="!front.data.value" :label="t('notifications.sms.send')" :busy-label="t('common.saving')" />
      <p class="mt-4 text-sm text-muted">
        {{ t('notifications.sms.readMore') }}
        <a :href="`/legal/privacy.html#${preferences.locale}`" class="font-semibold underline underline-offset-2">{{ t('signIn.privacy') }}</a>
        {{ t('order.summary.separator') }}
        <a :href="`/legal/terms.html#${preferences.locale}`" class="font-semibold underline underline-offset-2">{{ t('signIn.terms') }}</a>
      </p>
    </form>
    <div class="mt-4 flex justify-center gap-1" role="group" :aria-label="t('settings.language')">
      <button
        v-for="language in languages"
        :key="language.value"
        type="button"
        :lang="language.value"
        class="pressable min-h-11 rounded-lg px-4 active:bg-well"
        :class="preferences.locale === language.value ? 'font-semibold text-ink' : 'text-muted'"
        :aria-pressed="preferences.locale === language.value"
        @click="preferences.locale = language.value"
      >
        {{ language.label }}
      </button>
    </div>
  </main>
</template>
