<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import type { CorrectionMethod } from '@core/order'
import ConfirmSheet from '@/shared/ConfirmSheet.vue'
import PillTrack from '@/shared/PillTrack.vue'
import { pillActive, pillIdle, pillSegment } from '@/shared/pillTrack'

/**
 * "Correct invoice": why, then what happens, said before anything is saved ("Invoice 56 is voided
 * now…" or "…stays until you issue the revised one"). The business's correction method decides;
 * a business that asks each time chooses here, its usual way first.
 */
const props = defineProps<{
  number: string
  /** The business's setting: one method, or ask each time. */
  method: CorrectionMethod | 'ask'
  busy: boolean
  error?: string
}>()
const emit = defineEmits<{ correct: [reason: string, method: CorrectionMethod] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const reason = ref('')
const missing = ref(false)
const chosen = ref<CorrectionMethod>('void_and_replace')
const slides = ref(false)

const usual = computed(() => [t('office.correction.reasons.price'), t('office.correction.reasons.quantity'), t('office.correction.reasons.product')])
const using = computed<CorrectionMethod>(() => (props.method === 'ask' ? chosen.value : props.method))

function open() {
  reason.value = ''
  missing.value = false
  chosen.value = 'void_and_replace'
  slides.value = false
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

function choose(next: CorrectionMethod, event: MouseEvent) {
  slides.value = event.detail > 0
  chosen.value = next
}

function confirm() {
  const said = reason.value.trim()
  if (!said) {
    missing.value = true
    return
  }
  emit('correct', said, using.value)
}
const shownError = computed(() => (missing.value ? t('office.correction.needReason') : props.error))
const body = computed(() => (using.value === 'revise' ? t('office.correction.willRevise', { number: props.number }) : t('office.correction.willVoid', { number: props.number })))
</script>

<template>
  <ConfirmSheet
    ref="sheet"
    :title="t('office.correction.title', { number })"
    :body="body"
    :action-label="t('office.correction.start')"
    :safe-label="t('office.correction.back')"
    :busy="busy"
    :busy-label="t('common.saving')"
    :error="shownError"
    :destructive="using === 'void_and_replace'"
    :closes-on-confirm="false"
    @confirm="confirm"
  >
    <PillTrack v-if="method === 'ask'" class="mt-3" :label="t('office.correction.how')" :second="chosen === 'revise'" :slides="slides" data-vaul-no-drag>
      <button type="button" :class="[pillSegment, chosen === 'void_and_replace' ? pillActive : pillIdle]" :aria-pressed="chosen === 'void_and_replace'" @click="choose('void_and_replace', $event)">
        {{ t('office.correction.voidReplace') }}
      </button>
      <button type="button" :class="[pillSegment, chosen === 'revise' ? pillActive : pillIdle]" :aria-pressed="chosen === 'revise'" @click="choose('revise', $event)">
        {{ t('office.correction.revise') }}
      </button>
    </PillTrack>
    <div class="mt-3 flex flex-wrap gap-2" data-vaul-no-drag>
      <button
        v-for="said in usual"
        :key="said"
        type="button"
        class="pressable min-h-11 rounded-lg px-3 font-semibold"
        :class="reason === said ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap'"
        :aria-pressed="reason === said"
        @click="(reason = said), (missing = false)"
      >
        {{ said }}
      </button>
    </div>
    <label class="mt-3 block" data-vaul-no-drag>
      <span class="quiet-label">{{ t('office.correction.reason') }}</span>
      <input v-model="reason" class="mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base" maxlength="500" autocomplete="off" @input="missing = false" />
    </label>
  </ConfirmSheet>
</template>
