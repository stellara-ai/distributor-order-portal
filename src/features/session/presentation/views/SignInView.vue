<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { useBusinessBrand } from '@/shared/barMark'
import { pageWordmark } from '@/shared/brand'
import type { AppLocale } from '@/shared/i18n'
import { usePageTitle } from '@/shared/pageTitle'
import { usePreferencesStore } from '@/shared/preferences'
import { useBusinessFrontQuery } from '../../data/queries'
import { safeRedirect } from '../../model'
import { useSessionStore } from '../../state/session'
import SignInBrand from '../components/SignInBrand.vue'
import SignInForm from '../components/SignInForm.vue'
import { useSignIn } from './useSignIn'

/**
 * The way in, for people the office invited, in the look of the business whose address it is opened
 * at: its wordmark (else its name) and colors. Stellara's logo only at an address that is no
 * business's; nothing while that is unknown, so no one sees the wrong brand.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const preferences = usePreferencesStore()
const front = useBusinessFrontQuery()
useBusinessBrand(() => front.data.value ?? undefined)
const wordmark = computed(() => pageWordmark(front.data.value ?? undefined, preferences.theme))
usePageTitle(() => t('signIn.title'))

const signIn = useSignIn((user) => {
  session.set(user)
  void router.replace(safeRedirect(route.query.redirect))
})

// Each language names itself, so anyone can find their own.
const languages: { value: AppLocale; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
]
</script>

<template>
  <main class="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
    <SignInBrand :name="front.data.value === undefined ? undefined : (front.data.value?.name ?? null)" :wordmark="wordmark" />
    <div class="ui-card rounded-lg p-6 max-sm:p-5">
      <h1 class="mb-5 text-2xl leading-tight font-strong">{{ t('signIn.title') }}</h1>
      <SignInForm
        :step="signIn.step.value"
        :sent-to="signIn.email.value"
        :sent-by="signIn.sentBy.value"
        :working="signIn.working.value"
        :problem="signIn.problem.value"
        :can-resend="signIn.canResend.value"
        @email="signIn.requestCode"
        @code="signIn.verifyCode"
        @resend="signIn.resend"
        @email-instead="signIn.emailInstead"
        @start-over="signIn.startOver"
      />
    </div>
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
    <!-- Public pages outside the app, in the language chosen here. -->
    <p class="mt-2 flex justify-center gap-1 text-sm">
      <a :href="`/legal/terms.html#${preferences.locale}`" class="flex min-h-11 items-center rounded-lg px-3 text-muted underline-offset-2 hover:underline active:bg-well">{{ t('signIn.terms') }}</a>
      <a :href="`/legal/privacy.html#${preferences.locale}`" class="flex min-h-11 items-center rounded-lg px-3 text-muted underline-offset-2 hover:underline active:bg-well">{{ t('signIn.privacy') }}</a>
    </p>
  </main>
</template>
