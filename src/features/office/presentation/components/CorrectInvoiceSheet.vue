<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import type { CorrectionMethod } from '@core/order'
import ConfirmSheet from '@/shared/ConfirmSheet.vue'
import PillTrack from '@/shared/PillTrack.vue'
import ToggleSwitch from '@/shared/ToggleSwitch.vue'
import { pillActive, pillIdle, pillSegment } from '@/shared/pillTrack'

/**
 * "Void invoice" (or "Revise invoice"): why, then what happens, said before anything is saved. The
 * business's correction method decides; a business that asks each time chooses here, voiding first.
 * Voiding may cancel the order in the same step; then the reason is the cancel's, told to the customer.
 * A reason is needed: one of the usual ones, or Other with its own words (owner, 2026-12-04), as
 * Cancel order offers. Tapping the chosen one again lets it go.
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
}>()
const emit = defineEmits<{ correct: [reason: string, method: CorrectionMethod, cancel: boolean] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const field = useTemplateRef('field')
/** The usual reason chosen, in its words, or Other. */
const picked = ref('')
const typed = ref('')
const OTHER = 'other'
const reason = computed(() => (picked.value === OTHER ? typed.value.trim() : picked.value))
const missing = ref(false)
const chosen = ref<CorrectionMethod>('void_and_replace')
const slides = ref(false)
const cancel = ref(false)

const using = computed<CorrectionMethod>(() => (props.method === 'ask' ? chosen.value : props.method))
/** Canceling goes only with voiding. */
const canceling = computed(() => cancel.value && using.value === 'void_and_replace')
const usual = computed(() =>
  canceling.value
    ? [t('office.businessCancel.reasons.duplicate'), t('office.businessCancel.reasons.called'), t('office.businessCancel.reasons.stock')]
    : [t('office.correction.reasons.price'), t('office.correction.reasons.quantity'), t('office.correction.reasons.product')],
)

function open() {
  picked.value = ''
  typed.value = ''
  missing.value = false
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

async function pick(said: string) {
  picked.value = picked.value === said ? '' : said
  missing.value = false
  if (picked.value === OTHER) {
    await nextTick()
    field.value?.focus()
  }
}

function confirm() {
  const said = reason.value
  if (!said) {
    missing.value = true
    return
  }
  emit('correct', said, using.value, canceling.value)
}
const shownError = computed(() => (missing.value ? (canceling.value ? t('office.businessCancel.needReason') : t('office.correction.needReason')) : props.error))
const body = computed(() =>
  using.value === 'revise'
    ? t('office.correction.willRevise', { number: props.number })
    : canceling.value
      ? t('office.correction.willCancel', { number: props.number })
      : t('office.correction.willVoid', { number: props.number }),
)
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
    <div class="mt-3 flex flex-wrap gap-2" data-vaul-no-drag>
      <button
        v-for="said in usual"
        :key="said"
        type="button"
        class="pressable min-h-11 rounded-lg px-3 font-semibold"
        :class="picked === said ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap'"
        :aria-pressed="picked === said"
        @click="pick(said)"
      >
        {{ said }}
      </button>
      <button
        type="button"
        class="pressable min-h-11 rounded-lg px-3 font-semibold"
        :class="picked === OTHER ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap'"
        :aria-pressed="picked === OTHER"
        @click="pick(OTHER)"
      >
        {{ t('office.businessCancel.reasons.other') }}
      </button>
    </div>
    <label v-if="picked === OTHER" class="mt-3 block" data-vaul-no-drag>
      <span class="sr-only">{{ canceling ? t('office.businessCancel.reason') : t('office.correction.reason') }}</span>
      <input ref="field" v-model="typed" :placeholder="t('office.businessCancel.otherPlaceholder')" class="h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base" :maxlength="canceling ? 200 : 500" autocomplete="off" @input="missing = false" />
    </label>
  </ConfirmSheet>
</template>
