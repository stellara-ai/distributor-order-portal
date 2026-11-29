<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { cancelAsked } from '@core/cancelRequest'
import { hasSomethingToInvoice } from '@core/invoicing'
import { orderHasChanges } from '@core/orderChanges'
import { summarizeSentOrder } from '@core/ordering'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import ConfirmSheet from '@/shared/ConfirmSheet.vue'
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
 * What the office can do with the open order, the same on every screen: invoice it in one
 * press; or, when something on it has no price, set that price first (the main button opens the
 * line), with invoicing it as it is a second, smaller choice that asks before it issues anything,
 * since an issued invoice is locked; or answer the kitchen's cancel request first. An invoiced order can be taken back for a while, and asks for a price it lacks; after that
 * its invoice, with its total, takes the place of all that. Otherwise, where the order stands.
 */
const props = defineProps<{
  order: OfficeOrder
  /** Its delivery day has passed: what to do first is above, so invoicing it steps back. */
  late: boolean
  confirming: boolean
  /** No connection, or a batch is running. */
  disabled: boolean
  /** Pages are moving: presses wait for the order that comes to rest, and nothing greys out. */
  turning?: boolean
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
const withoutPrice = useTemplateRef('withoutPrice')
const undoable = useUndoWindow(() => props.order)

const asked = computed(() => cancelAsked(props.order))
const unpriced = computed(() => needsALook(props.order))
const nothing = computed(() => !hasSomethingToInvoice(props.order))

const label = computed(() => (orderHasChanges(props.order) ? t('office.confirmWithChanges') : t('office.confirmShort')))
const style = computed(() => (props.late ? 'border border-brand-edge bg-chosen text-brand-text active:bg-brand-tint' : 'bg-brand text-on-brand active:bg-brand-press'))
const priceStyle = computed(() => (props.late ? 'border border-waiting-edge bg-chosen text-waiting active:bg-waiting-tint' : 'bg-waiting text-ground active:opacity-90'))
/** Something has no price: the main button sets it, and invoicing as it is is the smaller choice. */
const pricing = computed(() => unpriced.value && !nothing.value)
const spoken = computed(() => (props.confirming || orderHasChanges(props.order) ? undefined : t('office.confirmNext')))
</script>

<template>
  <div :class="turning ? 'pointer-events-none' : ''">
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
        <AsyncButton
          class="raised pressable min-h-13 flex-1 rounded-lg bg-problem px-3 text-base font-normal hc:font-semibold text-ground active:opacity-90 disabled:opacity-60"
          :busy="answering"
          :disabled="disabled"
          :label="t('office.cancel.cancel')"
          :busy-label="t('office.edit.saving')"
          @click="question?.open()"
        />
      </div>
      <CancelQuestion ref="question" :reference="order.reference" @cancel="emit('answer', true)" />
    </template>
    <template v-else-if="order.status === 'sent'">
      <p v-if="nothing" class="mb-2 text-center text-sm font-semibold text-waiting">{{ t('office.nothingToInvoice') }}</p>
      <!-- Something has no price: pricing it comes first; invoicing it as it is asks first. The
           choice opens and closes above the main button, so the bar grows and shrinks, never jumps. -->
      <div
        class="grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-500 motion-safe:ease-drawer"
        :class="pricing ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"
        :inert="!pricing"
      >
        <div class="min-h-0 overflow-hidden">
          <AsyncButton
            class="mb-2 flex min-h-11 w-full items-center justify-center rounded-lg px-3 text-sm font-semibold text-waiting active:bg-waiting-tint disabled:opacity-60"
            :busy="confirming && pricing"
            :disabled="disabled"
            :label="t('office.confirmWithoutPrice')"
            :busy-label="t('office.confirming')"
            @click="withoutPrice?.open()"
          />
        </div>
      </div>
      <ConfirmSheet
        ref="withoutPrice"
        :title="t('office.withoutPrice.title')"
        :body="t('office.withoutPrice.body')"
        :action-label="t('office.confirmWithoutPrice')"
        :safe-label="t('office.withoutPrice.back')"
        :destructive="false"
        @confirm="emit('confirm')"
      />
      <!-- One button, Set price or Invoice: from one order to the next, its color and words fade across. -->
      <AsyncButton
        data-main
        class="raised pressable flex min-h-13 w-full items-center justify-center rounded-lg px-3 text-base font-normal hc:font-semibold whitespace-nowrap disabled:bg-well disabled:text-faint"
        :class="pricing ? priceStyle : style"
        :busy="confirming && !pricing"
        :disabled="disabled || (pricing ? confirming : nothing)"
        :busy-label="t('office.confirming')"
        :aria-label="pricing ? undefined : spoken"
        @click="pricing ? firstLineToLook()?.click() : emit('confirm')"
      >
        <span class="grid">
          <span class="col-start-1 row-start-1 inline-flex items-center justify-center motion-safe:transition-opacity motion-safe:duration-300 motion-safe:ease-drawer" :class="pricing ? '' : 'opacity-0'" :aria-hidden="!pricing">
            {{ t('office.setPrice') }}
          </span>
          <span class="col-start-1 row-start-1 inline-flex items-center justify-center motion-safe:transition-opacity motion-safe:duration-300 motion-safe:ease-drawer" :class="pricing ? 'opacity-0' : ''" :aria-hidden="pricing">
            <!-- A phone has room only for the short label; wider, it says the order was changed. -->
            <span v-if="label !== t('office.confirmShort')" class="max-sm:hidden">{{ label }}</span>
            <span :class="label !== t('office.confirmShort') ? 'sm:hidden' : ''">{{ t('office.confirmShort') }}</span>
          </span>
        </span>
        <!-- The arrow says "and next", or "to the line". -->
        <AppIcon name="chevron-right" class="-mr-1 ml-1 shrink-0" />
      </AsyncButton>
    </template>
    <InvoiceActions v-else-if="invoice" :sign="order.signable ? order.reference : undefined" :view="view" :invoice="invoice" :total="summarizeSentOrder(order).total" @print="emit('print', $event)" @retry="emit('retryInvoice')" />
    <div v-else class="flex items-center gap-2 @max-[20rem]/app:flex-col-reverse @max-[20rem]/app:items-stretch">
      <template v-if="undoable">
        <AsyncButton
          class="raised pressable min-h-13 rounded-lg border border-key-edge bg-key px-3.5 font-normal hc:font-semibold active:bg-tap disabled:opacity-60"
          :busy="undoing"
          :disabled="disabled"
          :label="t('office.notice.undo')"
          :busy-label="t('office.notice.undoing')"
          @click="undoQuestion?.open()"
        />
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
