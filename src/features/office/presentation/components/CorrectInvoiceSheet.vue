<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import type { CorrectionMethod } from '@core/order'
import ConfirmSheet from '@/shared/ConfirmSheet.vue'
import { useFormat } from '@/shared/format'
import PillTrack from '@/shared/PillTrack.vue'
import ToggleSwitch from '@/shared/ToggleSwitch.vue'
import { pillActive, pillIdle, pillSegment } from '@/shared/pillTrack'
import type { ReasonPick } from '../../model'
import ReasonPicker from './ReasonPicker.vue'
import { type ActionReasons, pickOf, wordsMissing } from './reasonPick'

/**
 * "Void invoice" (or "Revise invoice"): why, then what happens, said before anything is saved. The
 * business's correction method decides; a business that asks each time chooses here, voiding first.
 * Voiding may cancel the order in the same step; then the reason is the cancel's, told to the customer.
 * A reason is needed: one of the business's own, or Other with its own words (owner, 2026-12-04),
 * or Other alone where the business allows it (owner, 2026-12-06), as Cancel order offers.
 * Paid on already: voiding returns it all to the client's credit, revising below it returns the
 * difference (payments spec, rule 7), said before it is done.
 */
const props = defineProps<{
  number: string
  /** What it corrects: where the order goes and its total. */
  about?: string
  /** The business's setting: one method, or ask each time. */
  method: CorrectionMethod | 'ask'
  busy: boolean
  error?: string
  /** Who signed it, before delivery: the signature stays with it, so they are told before. */
  signedBy?: string
  reasons: ActionReasons
  /** What was paid on it, and whose credit it goes back to. */
  paid?: { cents: number; client: string }
}>()
const emit = defineEmits<{ correct: [pick: ReasonPick, method: CorrectionMethod, cancel: boolean] }>()
const { t } = useI18n()
const format = useFormat()
const sheet = useTemplateRef('sheet')
/** The reason chosen, in its words, or Other. */
const picked = ref('')
const typed = ref('')
/** What is missing when it was asked to go ahead: a reason, or Other's words. */
const missing = ref<'reason' | 'words'>()
const chosen = ref<CorrectionMethod>('void_and_replace')
const slides = ref(false)
const cancel = ref(false)

const using = computed<CorrectionMethod>(() => (props.method === 'ask' ? chosen.value : props.method))
/** Canceling goes only with voiding. */
const canceling = computed(() => cancel.value && using.value === 'void_and_replace')
/** Voiding and canceling at once takes the cancel's reasons, told to the customer. */
const offered = computed(() => (canceling.value ? props.reasons.cancel : props.reasons.correction))

function open() {
  picked.value = ''
  typed.value = ''
  missing.value = undefined
  chosen.value = 'void_and_replace'
  slides.value = false
  cancel.value = false
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

function choose(next: CorrectionMethod, event: MouseEvent) {
  slides.value = event.detail > 0
  chosen.value = next
}

function confirm() {
  if (!picked.value) {
    missing.value = 'reason'
    return
  }
  if (wordsMissing(picked.value, typed.value, props.reasons.correctionOtherWords)) {
    missing.value = 'words'
    return
  }
  emit('correct', pickOf(picked.value, typed.value), using.value, canceling.value)
}
const shownError = computed(() =>
  missing.value === 'words' ? t('office.reasons.otherNeedsWords') : missing.value === 'reason' ? (canceling.value ? t('office.businessCancel.needReason') : t('office.correction.needReason')) : props.error,
)
const body = computed(() =>
  using.value === 'revise'
    ? t('office.correction.willRevise', { number: props.number })
    : canceling.value
      ? t('office.correction.willCancel', { number: props.number })
      : t('office.correction.willVoid', { number: props.number }),
)
const paidWords = computed(() => {
  if (!props.paid || props.paid.cents <= 0) return undefined
  const words = { amount: format.money(props.paid.cents), client: props.paid.client }
  if (using.value === 'revise') return t('office.correction.paidRevise', words)
  return canceling.value ? t('office.correction.paidCancel', words) : t('office.correction.paidVoid', words)
})
const title = computed(() => (using.value === 'revise' ? t('office.correction.titleRevise', { number: props.number }) : t('office.correction.titleVoid', { number: props.number })))
const action = computed(() => (using.value === 'revise' ? t('office.correction.startRevise') : canceling.value ? t('office.correction.startCancel') : t('office.correction.startVoid')))
</script>

<template>
  <ConfirmSheet
    ref="sheet"
    :about="about"
    :title="title"
    :body="body"
    :action-label="action"
    :safe-label="t('office.correction.back')"
    :busy="busy"
    :busy-label="t('common.saving')"
    :error="shownError"
    :destructive="using === 'void_and_replace'"
    :closes-on-confirm="false"
    @confirm="confirm"
  >
    <p v-if="paidWords" class="mt-2 font-semibold [overflow-wrap:anywhere]">{{ paidWords }}</p>
    <p v-if="signedBy" class="mt-2 font-semibold [overflow-wrap:anywhere]">{{ t('office.correction.signed', { name: signedBy }) }}</p>
    <PillTrack v-if="method === 'ask'" class="mt-3" :label="t('office.correction.how')" :second="chosen === 'revise'" :slides="slides" data-vaul-no-drag>
      <button type="button" :class="[pillSegment, chosen === 'void_and_replace' ? pillActive : pillIdle]" :aria-pressed="chosen === 'void_and_replace'" @click="choose('void_and_replace', $event)">
        {{ t('office.correction.voidReplace') }}
      </button>
      <button type="button" :class="[pillSegment, chosen === 'revise' ? pillActive : pillIdle]" :aria-pressed="chosen === 'revise'" @click="choose('revise', $event)">
        {{ t('office.correction.revise') }}
      </button>
    </PillTrack>
    <ToggleSwitch v-if="using === 'void_and_replace'" class="mt-2" :label="t('office.correction.alsoCancel')" :hint="t('office.correction.alsoCancelHint')" :on="cancel" flush data-vaul-no-drag @flip="(cancel = !cancel), (picked = ''), (typed = '')" />
    <ReasonPicker
      v-model:picked="picked"
      v-model:typed="typed"
      :reasons="offered"
      :label="canceling ? t('office.businessCancel.reason') : t('office.correction.reason')"
      :maxlength="canceling ? 200 : 500"
      @input="missing = undefined"
    />
  </ConfirmSheet>
</template>
