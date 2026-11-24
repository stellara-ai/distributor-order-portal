<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { cancelAsked } from '@core/cancelRequest'
import { hasSomethingToInvoice } from '@core/invoicing'
import { orderHasChanges } from '@core/orderChanges'

import AppIcon from '@/shared/AppIcon.vue'
import type { OfficeOrder } from '../../model'
import CancelQuestion from './CancelQuestion.vue'
import { needsALook, needsPrice } from './inbox'
import OfficeStatusChip from './OfficeStatusChip.vue'
import { firstLineToLook } from './review'

/**
 * What the office can do with the open order, the same on every screen: invoice it, in
 * one press that says when a price is missing; or answer the kitchen's cancel request
 * first. An invoiced order still without a price asks for it. Otherwise, where the order stands.
 */
const props = defineProps<{
  order: OfficeOrder
  /** Its delivery day has passed: what to do first is above, so invoicing it steps back. */
  late: boolean
  confirming: boolean
  /** No connection, or a batch is running. */
  disabled: boolean
  answering: boolean
  answerFailed: boolean
}>()
const emit = defineEmits<{ confirm: []; answer: [cancel: boolean] }>()

const { t } = useI18n()
const question = useTemplateRef('question')

const asked = computed(() => cancelAsked(props.order))
const unpriced = computed(() => needsALook(props.order))
const nothing = computed(() => !hasSomethingToInvoice(props.order))

const label = computed(() => {
  if (unpriced.value) return t('office.confirmWithoutPrice')
  return orderHasChanges(props.order) ? t('office.confirmWithChanges') : t('office.confirmShort')
})
const style = computed(() => {
  if (unpriced.value) return `${props.late ? 'border-2 border-waiting bg-ground text-waiting active:bg-waiting-tint' : 'bg-waiting text-ground active:opacity-90'} @max-[22rem]/app:text-base`
  return props.late ? 'border-2 border-brand bg-ground text-brand-text active:bg-brand-tint' : 'bg-brand text-on-brand active:bg-brand-press'
})
const spoken = computed(() =>
  props.confirming || orderHasChanges(props.order) || unpriced.value ? undefined : t('office.confirmNext'),
)
</script>

<template>
  <div>
    <template v-if="asked">
      <p v-if="answerFailed" class="mb-2 text-center text-sm font-semibold text-problem" role="alert">{{ t('office.cancel.failed') }}</p>
      <div class="flex gap-2 @max-[22rem]/app:flex-col">
        <button
          type="button"
          data-answer
          class="pressable min-h-13 flex-1 rounded-xl border border-line-strong px-3 text-base font-bold active:bg-well disabled:opacity-60"
          :disabled="answering || disabled"
          @click="emit('answer', false)"
        >
          {{ t('office.cancel.keep') }}
        </button>
        <button
          type="button"
          class="pressable min-h-13 flex-1 rounded-xl bg-problem px-3 text-base font-bold text-ground active:opacity-90 disabled:opacity-60"
          :disabled="answering || disabled"
          @click="question?.open()"
        >
          {{ answering ? t('office.edit.saving') : t('office.cancel.cancel') }}
        </button>
      </div>
      <CancelQuestion ref="question" :reference="order.reference" @cancel="emit('answer', true)" />
    </template>
    <template v-else-if="order.status === 'sent'">
      <p v-if="nothing" class="mb-2 text-center text-sm font-semibold text-waiting">{{ t('office.nothingToInvoice') }}</p>
      <button
        type="button"
        class="pressable flex min-h-13 w-full items-center justify-center rounded-xl px-3 text-lg font-bold whitespace-nowrap disabled:bg-well disabled:text-faint"
        :class="style"
        :disabled="confirming || disabled || nothing"
        :aria-label="spoken"
        @click="emit('confirm')"
      >
        <template v-if="confirming">{{ t('office.confirming') }}</template>
        <!-- The arrow says "and next". A phone has room only for the short label; wider, it says the order was changed. -->
        <template v-else>
          <span v-if="label !== t('office.confirmShort') && !unpriced" class="max-sm:hidden">{{ label }}</span>
          <span :class="label !== t('office.confirmShort') && !unpriced ? 'sm:hidden' : ''">{{ unpriced ? label : t('office.confirmShort') }}</span>
          <AppIcon name="chevron-right" class="-mr-1 ml-1 shrink-0" />
        </template>
      </button>
    </template>
    <button
      v-else-if="needsPrice(order)"
      type="button"
      class="pressable flex min-h-13 w-full items-center justify-center rounded-xl border-2 border-waiting bg-ground px-3 text-lg font-bold text-waiting active:bg-waiting-tint disabled:opacity-60"
      :disabled="disabled"
      @click="firstLineToLook()?.click()"
    >
      {{ t('office.setPrice') }}
    </button>
    <p v-else class="flex min-h-13 items-center justify-center">
      <OfficeStatusChip :status="order.status" :delivered-at="order.deliveredAt" />
    </p>
  </div>
</template>
