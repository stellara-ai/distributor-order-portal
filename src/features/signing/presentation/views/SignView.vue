<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { type RouteLocationRaw, useRoute, useRouter } from 'vue-router'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import BottomActionBar from '@/shared/BottomActionBar.vue'
import { useConnection } from '@/shared/connection'
import { useFormat } from '@/shared/format'
import InvoiceLink from '@/shared/InvoiceLink.vue'
import { usePageTitle } from '@/shared/pageTitle'
import { vTopBar } from '@/shared/topBar'
import type { SigningRole } from '../../model'
import ItemCheck from '../components/ItemCheck.vue'
import SignaturePad from '../components/SignaturePad.vue'
import SignerChoice from '../components/SignerChoice.vue'
import SigningComment from '../components/SigningComment.vue'
import { smallPhoto } from './photo'
import { useSigning } from './useSigning'

/**
 * Signing one invoice: did everything arrive, then who is signing, then the signature, checked
 * before it is saved. The client signs on their own phone or computer, and before the delivery
 * day says only that they signed, as nothing has arrived. The business's own device is handed
 * over to whoever receives it, and the record says so. Or the office only marks the order
 * delivered, signed on paper or under the client's earlier signature. The total never changes.
 */
const props = defineProps<{ reference: string; role: SigningRole; /** Only marking it delivered. */ mark?: boolean; /** Opened from the driver's stop at this place, and goes back to it. */ driverStop?: string }>()

const { t } = useI18n()
const format = useFormat()
const router = useRouter()
const route = useRoute()
const online = useConnection()
const signing = useSigning(props.reference, props.role, props.mark)
const { invoice, step } = signing
const pad = useTemplateRef('pad')
const signed = ref(false)
const photoFailed = ref(false)

const title = computed(() => {
  if (props.mark) return t('signing.markDelivered')
  return invoice.value ? t('signing.title', { number: invoice.value.number }) : t('signing.sign')
})
usePageTitle(() => title.value)

// The office's view the order was opened from (`?view=`) goes back with it.
const home = computed<RouteLocationRaw>(() =>
  props.driverStop
    ? { name: 'drive-stop', params: { place: props.driverStop }, query: typeof route.query.day === 'string' ? { day: route.query.day } : {} }
    : props.role === 'staff'
    ? { name: 'office-order', params: { reference: props.reference }, query: typeof route.query.view === 'string' ? { view: route.query.view } : {} }
    : { name: 'order-history', query: { order: props.reference } },
)

function back() {
  if (step.value === 'ask' || step.value === 'paper' || (step.value === 'sign' && signing.question.value === 'none')) void router.push(home.value)
  else signing.back()
}

const outcomeText = computed(() => {
  if (signing.outcome.value === 'signed') return signing.reason.value ?? t('signing.signingFor', { number: invoice.value?.number ?? '' })
  if (signing.outcome.value === 'signed_early') return t('signing.early')
  if (signing.outcome.value === 'exceptions') return t('signing.withProblems')
  return signing.outcome.value === 'not_checked' ? t('signing.notChecked') : t('signing.everything')
})

const problemText = computed(() => {
  if (signing.problem.value === 'offline') return t('signing.offline')
  if (signing.problem.value === 'notAllowed') return t('common.notAllowed')
  return signing.problem.value === 'closed' ? t('signing.closed') : t('signing.failed')
})

async function takePhoto(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  photoFailed.value = false
  try {
    signing.photo.value = file ? await smallPhoto(file) : undefined
  } catch (error) {
    console.error('Reading the photo failed', error)
    photoFailed.value = true
  }
}

const big = 'raised pressable min-h-16 w-full rounded-lg px-5 text-left text-lg disabled:opacity-60'
const lead = 'bg-brand text-on-brand active:bg-brand-press'
const key = 'border border-key-edge bg-key active:bg-tap'
const main = 'raised pressable min-h-14 w-full rounded-lg bg-brand px-5 text-lg text-on-brand active:bg-brand-press disabled:bg-well disabled:text-faint hc:font-semibold'
</script>

<template>
  <div class="ui-page flex min-h-dvh flex-col text-ink">
    <header v-top-bar class="ui-top-bar flex items-center gap-1 px-2 pt-[env(safe-area-inset-top,0px)] text-on-bar hc:border-b hc:border-bar-edge">
      <button type="button" class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg ui-bar-button" :aria-label="t('order.back')" :disabled="signing.saving.value" @click="back">
        <AppIcon name="chevron-left" />
      </button>
      <h1 class="min-w-0 flex-1 truncate py-3 text-lg font-bold">{{ title }}</h1>
    </header>

    <main class="mx-auto w-full max-w-2xl flex-1 px-4 pt-5 pb-[calc(var(--shadow-room)+env(safe-area-inset-bottom,0px))]">
      <p v-if="signing.query.isPending.value" class="py-10 text-center text-muted" role="status">{{ t('session.loading') }}</p>
      <div v-else-if="signing.query.isError.value" class="py-10 text-center" role="alert">
        <p class="font-semibold">{{ t('order.loadFailed') }}</p>
        <button type="button" class="raised pressable mt-3 h-11 rounded-lg border border-key-edge bg-key px-5 active:bg-tap" @click="signing.query.refetch()">{{ t('order.retry') }}</button>
      </div>

      <div v-else-if="step === 'done'" class="py-10 text-center">
        <AppIcon name="check" :size="48" class="mx-auto text-brand-text" />
        <p class="mt-3 text-xl font-semibold" role="status">{{ t('signing.saved') }}</p>
        <RouterLink :to="home" :class="main" class="mt-6 flex items-center justify-center">{{ t('signing.backToOrder') }}</RouterLink>
      </div>

      <div v-else-if="!invoice || invoice.may === 'nothing'" class="py-10 text-center">
        <p class="text-lg font-semibold">{{ t('signing.nothing') }}</p>
        <RouterLink :to="home" class="raised pressable mt-4 inline-flex min-h-12 items-center rounded-lg border border-key-edge bg-key px-5 active:bg-tap">{{ t('signing.backToOrder') }}</RouterLink>
      </div>

      <template v-else>
        <p class="text-xl font-semibold [overflow-wrap:anywhere]">{{ invoice.locationName }}</p>
        <p class="tabular text-muted">{{ format.day(invoice.deliveryDate) }}{{ t('order.summary.separator') }}{{ t('order.summary.products', invoice.lines.length) }}{{ t('order.summary.separator') }}{{ format.money(invoice.total) }}</p>
        <InvoiceLink v-if="signing.invoiceLink.value" class="mt-3" :invoice="signing.invoiceLink.value" @retry="signing.readInvoice" />

        <!-- Before its day, not delivered yet leads; from its day, everything arrived does. -->
        <section v-if="step === 'ask' && signing.question.value === 'presets'" class="mt-6 flex flex-col gap-3">
          <h2 class="text-2xl font-semibold">{{ t('signing.question') }}</h2>
          <button type="button" :class="[big, invoice.beforeDay ? key : lead]" @click="signing.answer('all_received')">{{ t('signing.everything') }}</button>
          <button v-if="signing.rules.value.checkItems" type="button" :class="[big, key]" @click="step = 'check'">{{ t('signing.check') }}</button>
          <button type="button" :class="[big, key]" @click="signing.answer('not_checked')">{{ t('signing.cannotCheck') }}</button>
          <button v-if="invoice.may === 'either'" type="button" :class="[big, invoice.beforeDay ? `${lead} -order-1` : key]" @click="signing.answer('signed_early')">{{ t('signing.early') }}</button>
        </section>

        <!-- The location's own reasons: each counts as delivered in full, and names itself on the signed copy. -->
        <section v-else-if="step === 'ask'" class="mt-6 flex flex-col gap-3">
          <h2 class="text-2xl font-semibold">{{ t('signing.reasonQuestion') }}</h2>
          <button v-for="({ name }, index) in signing.rules.value.reasons" :key="name" type="button" :class="[big, index === 0 ? lead : key, '[overflow-wrap:anywhere]']" @click="signing.answer('signed', name)">{{ name }}</button>
          <button v-if="signing.rules.value.checkItems" type="button" :class="[big, key]" @click="step = 'check'">{{ t('signing.check') }}</button>
        </section>

        <section v-else-if="step === 'check'" class="mt-6">
          <h2 class="mb-3 text-2xl font-semibold">{{ t('signing.check') }}</h2>
          <ItemCheck
            :lines="signing.lines.value"
            :arrived="signing.arrived"
            :marks="signing.marks.value"
            :problem-types="signing.rules.value.problemTypes"
            @arrive="signing.tick"
            @all="signing.tickAll"
            @mark="(id, mark) => (signing.marks.value = { ...signing.marks.value, [id]: mark })"
          />
          <button type="button" :class="main" class="mt-5" :disabled="!signing.checkReady.value" @click="signing.checked">{{ t('signing.continue') }}</button>
        </section>

        <section v-else-if="step === 'sign'" class="mt-6 space-y-5">
          <p class="rounded-lg bg-well px-4 py-3 font-semibold">{{ outcomeText }}</p>
            <!-- The client signed before: what arrived goes under that signature, or a new one. -->
            <div v-if="invoice.early && role === 'staff'" class="space-y-2">
              <p>{{ t('signing.already', { name: invoice.early.signerName, time: format.dateTime(invoice.early.signedAt) }) }}</p>
              <button
                type="button"
                class="pressable min-h-12 w-full rounded-lg border px-4"
                :class="signing.underEarly.value ? 'border-brand bg-brand text-on-brand' : 'border-key-edge bg-key active:bg-tap'"
                :aria-pressed="signing.underEarly.value"
                @click="signing.underEarly.value = !signing.underEarly.value"
              >
                {{ t('signing.useEarly') }}
              </button>
            </div>
            <div v-if="!signing.underEarly.value">
              <h2 class="mb-2 text-xl font-semibold">{{ t('signing.who') }}</h2>
              <SignerChoice
                :self="invoice.self"
                :signers="invoice.signers"
                :contact-id="signing.contactId.value"
                :typing="signing.typing.value"
                :name="signing.name.value"
                :email="signing.email.value"
                @email="(email) => (signing.email.value = email)"
                @contact="(id) => ((signing.contactId.value = id), (signing.name.value = ''))"
                @typing="(typing) => (signing.typing.value = typing)"
                @name="(name) => (signing.name.value = name)"
              />
            </div>
            <div v-if="!signing.underEarly.value">
              <h2 class="mb-2 text-xl font-semibold">{{ t('signing.sign') }}</h2>
              <SignaturePad ref="pad" :disabled="signing.saving.value" @change="(empty) => (signed = !empty)" />
            </div>
            <SigningComment v-model="signing.comment.value" :disabled="signing.saving.value" />
          <p v-if="signing.signerReady.value && (signed || signing.underEarly.value)" class="text-muted [overflow-wrap:anywhere]">{{ t('signing.lockedAfter', { name: signing.signerName.value }) }}</p>
        </section>

        <section v-else class="mt-6 space-y-4">
          <p class="rounded-lg bg-well px-4 py-3 font-semibold">
            {{ invoice.early ? t('signing.already', { name: invoice.early.signerName, time: format.dateTime(invoice.early.signedAt) }) : t('signing.noSignature') }}
          </p>
          <label v-if="!invoice.early" class="raised pressable flex min-h-14 w-full cursor-pointer items-center justify-center rounded-lg border border-key-edge bg-key px-4 active:bg-tap">
            <input type="file" accept="image/*" capture="environment" class="sr-only" @change="takePhoto" />
            <span>{{ signing.photo.value ? t('signing.photoTaken') : t('signing.photo') }}</span>
          </label>
          <p v-if="photoFailed" class="font-semibold text-problem" role="alert">{{ t('signing.photoFailed') }}</p>
          <SigningComment v-model="signing.comment.value" :disabled="signing.saving.value" />
          <p class="text-muted">{{ t('signing.markLocked') }}</p>
        </section>

        <!-- Save, under the thumb: the last step, wherever the page has scrolled. -->
        <BottomActionBar v-if="step === 'sign' || step === 'paper'" class="-mx-4 mt-5 px-4 pt-2.5">
          <template #notice>
            <p v-if="signing.problem.value" class="mb-2.5 font-semibold text-problem" role="alert">{{ problemText }}</p>
            <p v-else-if="!online" class="mb-2.5 font-semibold text-waiting" role="status">{{ t('signing.offline') }}</p>
          </template>
          <AsyncButton
            :class="main"
            :busy="signing.saving.value"
            :disabled="!online || (step === 'sign' && (!signing.signerReady.value || (!signed && !signing.underEarly.value)))"
            :label="mark ? t('signing.markDelivered') : t('signing.save')"
            :busy-label="t('signing.saving')"
            @click="signing.record(pad?.image())"
          />
        </BottomActionBar>
      </template>
    </main>
  </div>
</template>
