<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'

import type { SignInProblem } from '../../model'

/** Asks for the email, then for the code sent to it. */
const props = defineProps<{
  step: 'email' | 'code'
  /** Where the code was sent. */
  sentTo: string
  working: boolean
  problem?: SignInProblem
  canResend: boolean
}>()
const emit = defineEmits<{ email: [address: string]; code: [code: string]; resend: []; startOver: [] }>()

const { t } = useI18n()
const address = ref(props.sentTo)
const code = ref('')
const field = useTemplateRef<HTMLInputElement>('field')

const message = computed(() => {
  if (props.problem === 'wrongCode') return t('signIn.wrongCode')
  if (props.problem === 'tooMany') return t('signIn.tooMany')
  if (props.problem === 'notSent') return t('signIn.notSent')
  return props.problem === 'offline' ? t('signIn.offline') : undefined
})

watch(
  () => props.step,
  async () => {
    code.value = ''
    await nextTick()
    field.value?.focus()
  },
)
// A wrong code is typed again from the start.
watch(
  () => props.problem,
  (problem) => {
    if (problem !== 'wrongCode') return
    code.value = ''
    field.value?.focus()
  },
)

const input = 'mt-1.5 block h-13 w-full rounded-lg border border-key-edge bg-ground px-3.5 text-lg text-ink focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand'
const primary = 'raised pressable mt-4 flex min-h-13 w-full items-center justify-center rounded-lg bg-brand px-4 text-base font-normal hc:font-semibold text-on-brand active:bg-brand-press disabled:bg-well disabled:text-faint'
const quiet = 'pressable min-h-11 rounded-lg px-2 text-secondary-text active:bg-well disabled:text-faint'
</script>

<template>
  <form v-if="step === 'email'" @submit.prevent="emit('email', address)">
    <label for="sign-in-email" class="quiet-label">{{ t('signIn.email') }}</label>
    <input
      id="sign-in-email"
      ref="field"
      v-model="address"
      type="email"
      required
      autocomplete="email"
      autocapitalize="none"
      autocorrect="off"
      spellcheck="false"
      enterkeyhint="send"
      :class="input"
    />
    <AsyncButton type="submit" :class="primary" :busy="working" :label="t('signIn.send')" :busy-label="t('signIn.sending')" />
  </form>

  <form v-else @submit.prevent="emit('code', code)">
    <p class="text-muted [overflow-wrap:anywhere]">{{ t('signIn.sentTo', { email: sentTo }) }}</p>
    <label for="sign-in-code" class="quiet-label mt-4 block">{{ t('signIn.code') }}</label>
    <input
      id="sign-in-code"
      ref="field"
      v-model="code"
      type="text"
      required
      inputmode="numeric"
      autocomplete="one-time-code"
      maxlength="12"
      enterkeyhint="done"
      class="tabular text-center tracking-[0.25em]"
      :class="input"
    />
    <AsyncButton type="submit" :class="primary" :busy="working" :label="t('signIn.enter')" :busy-label="t('signIn.checking')" />
    <div class="mt-3 flex flex-wrap justify-between gap-x-3">
      <button type="button" class="-ml-2" :class="quiet" @click="emit('startOver')">{{ t('signIn.otherEmail') }}</button>
      <button type="button" class="-mr-2" :class="quiet" :disabled="!canResend" @click="emit('resend')">{{ t('signIn.resend') }}</button>
    </div>
  </form>

  <p v-if="message" role="alert" class="mt-4 font-semibold text-problem">{{ message }}</p>
</template>
