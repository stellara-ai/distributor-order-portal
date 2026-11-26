<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { cancelAsked } from '@core/cancelRequest'
import { hasSomethingToInvoice } from '@core/invoicing'
import { orderHasChanges } from '@core/orderChanges'
import { summarizeSentOrder } from '@core/ordering'

import AppIcon from '@/shared/AppIcon.vue'
import type { OfficeOrder } from '../../model'
import type { InvoiceState } from '../../model/invoice'
import CancelQuestion from './CancelQuestion.vue'
import InvoiceActions from './InvoiceActions.vue'
import { needsALook, needsPrice } from './inbox'
import OfficeStatusChip from './OfficeStatusChip.vue'
import { firstLineToLook } from './review'
import UndoQuestion from './UndoQuestion.vue'
import { useUndoWindow } from './useUndoWindow'

/**
 * What the office can do with the open order, the same on every screen: invoice it, in
 * one press that says when a price is missing; or answer the kitchen's cancel request
 * first. An invoiced order can be taken back for a while, and asks for a price it lacks; after that
 * its invoice, with its total, takes the place of all that. Otherwise, where the order stands.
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
  undoing: boolean
  /** Absent while the order has no invoice. */
  invoice?: InvoiceState
  /** The office's view the order was opened from, kept through signing so the way back returns to it. */
  view?: string
}>()
const emit = defineEmits<{ confirm: []; answer: [cancel: boolean]; undo: []; print: [url: string]; retryInvoice: [] }>()

const { t } = useI18n()
const question = useTemplateRef('question')
const undoQuestion = useTemplateRef('undoQuestion')
const undoable = useUndoWindow(() => props.order)

const asked = computed(() => cancelAsked(props.order))
const unpriced = computed(() => needsALook(props.order))
const nothing = computed(() => !hasSomethingToInvoice(props.order))

const label = computed(() => {
  if (unpriced.value) return t('office.confirmWithoutPrice')
  return orderHasChanges(props.order) ? t('office.confirmWithChanges') : t('office.confirmShort')
})
const style = computed(() => {
  if (unpriced.value) return `${props.late ? 'border border-waiting-edge bg-chosen text-waiting active:bg-waiting-tint' : 'bg-waiting text-ground active:opacity-90'} @max-[22rem]/app:text-base`
  return props.late ? 'border border-brand-edge bg-chosen text-brand-text active:bg-brand-tint' : 'bg-brand text-on-brand active:bg-brand-press'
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
          class="raised pressable min-h-13 flex-1 rounded-lg border border-key-edge bg-key px-3 text-base font-normal hc:font-semibold active:bg-tap disabled:opacity-60"
          :disabled="answering || disabled"
          @click="emit('answer', false)"
        >
          {{ t('office.cancel.keep') }}
        </button>
        <button
          type="button"
          class="raised pressable min-h-13 flex-1 rounded-lg bg-problem px-3 text-base font-normal hc:font-semibold text-ground active:opacity-90 disabled:opacity-60"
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
        class="raised pressable flex min-h-13 w-full items-center justify-center rounded-lg px-3 text-base font-normal hc:font-semibold whitespace-nowrap disabled:bg-well disabled:text-faint"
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
    <InvoiceActions v-else-if="invoice" :sign="order.signable ? order.reference : undefined" :view="view" :invoice="invoice" :total="summarizeSentOrder(order).total" @print="emit('print', $event)" @retry="emit('retryInvoice')" />
    <div v-else class="flex items-center gap-2 @max-[20rem]/app:flex-col-reverse @max-[20rem]/app:items-stretch">
      <template v-if="undoable">
        <button
          type="button"
          class="raised pressable min-h-13 rounded-lg border border-key-edge bg-key px-3.5 font-normal hc:font-semibold active:bg-tap disabled:opacity-60"
          :disabled="undoing || disabled"
          @click="undoQuestion?.open()"
        >
          {{ undoing ? t('office.notice.undoing') : t('office.notice.undo') }}
        </button>
        <UndoQuestion ref="undoQuestion" :label="order.location.name" @undo="emit('undo')" />
      </template>
      <button
        v-if="needsPrice(order)"
        type="button"
        class="raised pressable flex min-h-13 min-w-0 flex-1 items-center justify-center rounded-lg border border-waiting-edge bg-chosen px-3 text-base font-normal hc:font-semibold whitespace-nowrap text-waiting active:bg-waiting-tint disabled:opacity-60"
        :disabled="disabled"
        @click="firstLineToLook()?.click()"
      >
        {{ t('office.setPrice') }}
      </button>
      <p v-else class="flex min-h-13 min-w-0 flex-1 items-center justify-center">
        <OfficeStatusChip :status="order.status" :confirmed-at="order.confirmedAt" :delivered-at="order.deliveredAt" />
      </p>
    </div>
  </div>
</template>
