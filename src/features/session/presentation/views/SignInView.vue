<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import type { AppLocale } from '@/shared/i18n'
import { usePreferencesStore } from '@/shared/preferences'
import { safeRedirect } from '../../model'
import { useSessionStore } from '../../state/session'
import SignInForm from '../components/SignInForm.vue'
import { useSignIn } from './useSignIn'

/** The way in, for people the office invited. */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const preferences = usePreferencesStore()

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
    <!-- Stellara's mark, the base look until a business's own sign-in page is set. -->
    <img src="/brand-default/logo-light.png" :alt="t('signIn.brand')" class="mx-auto mb-6 h-10 w-auto dark:hidden" width="1200" height="324" />
    <img src="/brand-default/logo-dark.png" :alt="t('signIn.brand')" class="mx-auto mb-6 hidden h-10 w-auto dark:block" width="1200" height="324" />
    <div class="ui-card rounded-lg p-6 max-sm:p-5">
      <h1 class="mb-5 text-2xl leading-tight font-strong">{{ t('signIn.title') }}</h1>
      <SignInForm
        :step="signIn.step.value"
        :sent-to="signIn.email.value"
        :working="signIn.working.value"
        :problem="signIn.problem.value"
        :can-resend="signIn.canResend.value"
        @email="signIn.requestCode"
        @code="signIn.verifyCode"
        @resend="signIn.resend"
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
  </main>
</template>
