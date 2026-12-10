<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import AsyncButton from '@/shared/AsyncButton.vue'
import { useBusinessBrand } from '@/shared/barMark'
import { pageWordmark } from '@/shared/brand'
import { usePageTitle } from '@/shared/pageTitle'
import { usePreferencesStore } from '@/shared/preferences'
import { useBusinessFrontQuery } from '../../data/queries'
import { useSessionStore } from '../../state/session'
import SignInBrand from '../components/SignInBrand.vue'
import { useLinkSignIn } from './useLinkSignIn'

/**
 * Where the link sent with a code opens: one tap signs in on this device, in the business's look.
 * A link already used or past its hour says so, with the way to a new code.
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

const link = useLinkSignIn(route.hash, (user) => {
  session.set(user)
  // The token leaves the address, so Back never offers it again.
  void router.replace({ name: 'home' })
})

const message = computed(() => {
  const problem = link.problem.value
  if (problem === 'wrongCode') return t('signIn.link.used')
  if (problem === 'tooMany') return t('signIn.tooMany')
  return problem ? t('signIn.link.failed') : undefined
})
const spent = computed(() => link.problem.value === 'wrongCode')
</script>

<template>
  <main class="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
    <SignInBrand :name="front.data.value === undefined ? undefined : (front.data.value?.name ?? null)" :wordmark="wordmark" />
    <div class="ui-card rounded-lg p-6 max-sm:p-5">
      <h1 class="mb-2 text-2xl leading-tight font-strong">{{ t('signIn.title') }}</h1>
      <p v-if="!spent" class="text-muted">{{ t('signIn.link.tap') }}</p>
      <p v-if="message" role="alert" class="mt-2 font-semibold text-problem">{{ message }}</p>
      <RouterLink
        v-if="spent"
        :to="{ name: 'sign-in' }"
        class="raised pressable mt-4 flex min-h-13 w-full items-center justify-center rounded-lg bg-brand px-4 text-base text-on-brand active:bg-brand-press"
      >
        {{ t('signIn.link.newCode') }}
      </RouterLink>
      <AsyncButton
        v-else
        class="raised pressable mt-4 flex min-h-13 w-full items-center justify-center rounded-lg bg-brand px-4 text-base font-normal hc:font-semibold text-on-brand active:bg-brand-press disabled:bg-well disabled:text-faint"
        :busy="link.working.value"
        :label="t('signIn.enter')"
        :busy-label="t('signIn.checking')"
        @click="link.signIn"
      />
    </div>
  </main>
</template>
