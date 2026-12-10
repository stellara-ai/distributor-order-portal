<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'

import type { CodeWay, SignInProblem } from '../../model'

/** Asks for the email and how the code should come (by text or by email), then for the code. */
const props = defineProps<{
  step: 'email' | 'code'
  /** Where the code was sent. */
  sentTo: string
  /** How it was sent. */
  sentBy: CodeWay
  working: boolean
  problem?: SignInProblem
  canResend: boolean
}>()
const emit = defineEmits<{ email: [address: string, by: CodeWay]; code: [code: string]; resend: []; emailInstead: []; startOver: [] }>()

const { t } = useI18n()
const address = ref(props.sentTo)
const code = ref('')
const field = useTemplateRef<HTMLInputElement>('field')
// The way pressed, so only that button shows it is working.
const pressed = ref<CodeWay>('text')
/** What is missing from the field, said under it in the page's language (never the browser's bubble). */
const missing = ref<'noEmail' | 'badEmail' | 'noCode'>()
function ask(by: CodeWay) {
  const typed = address.value.trim()
  missing.value = typed === '' ? 'noEmail' : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed) ? undefined : 'badEmail'
  if (missing.value) return field.value?.focus()
  pressed.value = by
  emit('email', address.value, by)
}
// Typing again takes the message away.
watch([address, code, () => props.step], () => (missing.value = undefined))
function enter() {
  missing.value = code.value.trim() === '' ? 'noCode' : undefined
  if (missing.value) return field.value?.focus()
  emit('code', code.value)
}

const message = computed(() => {
  if (missing.value === 'noEmail') return t('signIn.noEmail')
  if (missing.value === 'badEmail') return t('common.badEmail')
  if (missing.value === 'noCode') return t('signIn.noCode')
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

const input = 'mt-1.5 block h-13 w-full ui-field px-3.5 text-lg text-ink focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand'
const primary = 'raised pressable mt-4 flex min-h-13 w-full items-center justify-center rounded-lg bg-brand px-4 text-base font-normal hc:font-semibold text-on-brand active:bg-brand-press disabled:bg-well disabled:text-faint'
const secondary = 'pressable mt-3 flex min-h-13 w-full items-center justify-center rounded-lg border border-line-strong px-4 text-base text-ink active:bg-well disabled:text-faint'
const quiet = 'pressable min-h-11 rounded-lg px-2 text-secondary-text active:bg-well disabled:text-faint'
</script>

<template>
  <!-- Enter sends by text, the first choice; email is the second button. -->
  <form v-if="step === 'email'" novalidate @submit.prevent="ask('text')">
    <label for="sign-in-email" class="quiet-label">{{ t('signIn.email') }}</label>
    <input
      id="sign-in-email"
      ref="field"
      v-model="address"
      type="email"
      required
      :aria-invalid="missing === 'noEmail' || missing === 'badEmail' || undefined"
      aria-describedby="sign-in-message"
      autocomplete="email"
      autocapitalize="none"
      autocorrect="off"
      spellcheck="false"
      enterkeyhint="send"
      :class="input"
    />
    <AsyncButton type="submit" :class="primary" :busy="working && pressed === 'text'" :disabled="working" :label="t('signIn.sendText')" :busy-label="t('signIn.sending')" />
    <AsyncButton :class="secondary" :busy="working && pressed === 'email'" :disabled="working" :label="t('signIn.send')" :busy-label="t('signIn.sending')" @click="ask('email')" />
  </form>

  <form v-else novalidate @submit.prevent="enter">
    <p class="text-muted [overflow-wrap:anywhere]">{{ sentBy === 'text' ? t('signIn.sentByText', { email: sentTo }) : t('signIn.sentTo', { email: sentTo }) }}</p>
    <label for="sign-in-code" class="quiet-label mt-4 block">{{ t('signIn.code') }}</label>
    <input
      id="sign-in-code"
      ref="field"
      v-model="code"
      type="text"
      required
      inputmode="numeric"
      :aria-invalid="missing === 'noCode' || undefined"
      aria-describedby="sign-in-message"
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
    <button v-if="sentBy === 'text'" type="button" class="-ml-2" :class="quiet" :disabled="!canResend" @click="emit('emailInstead')">{{ t('signIn.emailInstead') }}</button>
  </form>

  <p v-if="message" id="sign-in-message" role="alert" class="mt-4 font-semibold text-problem">{{ message }}</p>
</template>
