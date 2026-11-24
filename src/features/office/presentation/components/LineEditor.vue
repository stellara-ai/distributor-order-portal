<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { type Cents, lineAmount, type Thousandths } from '@core/money'
import { type LineChange, type RemovalReason, removalReasons } from '@core/orderChanges'

import { useFormat } from '@/shared/format'
import { MAX_PRICE_DIGITS } from '@/shared/keypad'
import NumberPad from '@/shared/NumberPad.vue'
import { removalReasonLabel } from '@/shared/removalReason'
import AppIcon from '@/shared/AppIcon.vue'
import { isStale, useEditLine } from '../../data/queries'
import type { LineTarget } from '../../data/source'
import type { OfficeOrder } from '../../model'

/** One line as the editor shows it: a catalog product or a request, with what the chef ordered. */
export interface EditorLine {
  target: LineTarget
  name: string
  /** How it is sold; absent for a request. */
  unit?: string
  quantity: Thousandths
  unitPrice: Cents | null
  change?: LineChange
}

type Field = 'quantity' | 'price'

/**
 * Changes one line of an order: its quantity, a price when it has none, or its
 * removal with a reason. The chef's number pad types into the field chosen above
 * it; a price fills from the right like a cash register, so 1, 2, 5, 0 is $12.50.
 * On a phone it rises from the bottom, under the thumb. The change is checked by
 * the shared rules where it is saved.
 */
const props = defineProps<{ order: OfficeOrder }>()

const { t } = useI18n()
const format = useFormat()
const editLine = useEditLine()

const dialog = ref<HTMLDialogElement>()
const line = ref<EditorLine>()
/** The order as it was when the line was opened: a change the kitchen makes meanwhile is never saved over unseen. */
const revision = ref(0)
const isOpen = ref(false)
/** Counts openings, so the pad starts fresh each time. */
const opened = ref(0)
const field = ref<Field>('quantity')
/** Whole units, as the pad types them. */
const quantity = ref(0)
const price = ref<Cents>(0)
const saveForClient = ref(false)
const removing = ref(false)
const reason = ref<RemovalReason>()
const problem = ref<string>()

const original = computed(() => line.value?.change?.originalQuantity ?? line.value?.quantity ?? 0)
const needsPrice = computed(() => line.value?.unitPrice === null)
const isRemoved = computed(() => line.value?.quantity === 0)
const unitPrice = computed(() => (needsPrice.value ? (price.value > 0 ? price.value : undefined) : (line.value?.unitPrice ?? undefined)))
const amount = computed(() => (unitPrice.value === undefined ? undefined : lineAmount(unitPrice.value, quantity.value * 1000)))

function open(target: EditorLine) {
  line.value = target
  revision.value = props.order.revision
  quantity.value = Math.round((target.quantity === 0 ? original.value : target.quantity) / 1000)
  price.value = 0
  // A line without a price is opened to price it, so the pad starts there.
  field.value = target.unitPrice === null ? 'price' : 'quantity'
  saveForClient.value = false
  removing.value = false
  reason.value = undefined
  problem.value = undefined
  editLine.reset()
  opened.value += 1
  isOpen.value = true
  dialog.value?.showModal()
}

function close() {
  dialog.value?.close()
}

function type(value: number) {
  problem.value = undefined
  if (field.value === 'quantity') quantity.value = value
  else price.value = value
}

async function send(next: Thousandths, extra: { reason?: RemovalReason; unitPrice?: Cents } = {}) {
  if (!line.value || editLine.isPending.value) return
  try {
    await editLine.mutateAsync({
      reference: props.order.reference,
      revision: revision.value,
      edit: {
        target: line.value.target,
        quantity: next,
        ...extra,
        savePriceForClient: extra.unitPrice !== undefined && line.value.target.kind === 'product' && saveForClient.value,
      },
    })
    close()
  } catch (error) {
    problem.value = isStale(error) ? t('office.edit.stale') : t('office.edit.failed')
  }
}

function save() {
  problem.value = undefined
  // A quantity of zero is a removal, which needs its reason.
  if (quantity.value === 0) {
    removing.value = true
    return
  }
  send(quantity.value * 1000, needsPrice.value && unitPrice.value !== undefined ? { unitPrice: unitPrice.value } : {})
}

function remove() {
  if (reason.value) send(0, { reason: reason.value })
}

const tileClass = 'pressable flex min-h-18 min-w-0 flex-col justify-center rounded-xl border-2 px-3 py-2 text-left'
function tileState(which: Field) {
  return field.value === which ? 'border-brand bg-brand-tint' : 'border-line active:bg-well'
}

defineExpose({ open })
</script>

<template>
  <dialog
    ref="dialog"
    class="m-0 mt-auto max-h-[94dvh] w-full max-w-none rounded-t-2xl bg-ground px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] text-ink outline-none backdrop:bg-black/55 sm:m-auto sm:max-w-md sm:rounded-2xl sm:p-5"
    :aria-label="line?.name"
    @close="isOpen = false"
    @click.self="close"
  >
    <template v-if="line">
      <div class="flex items-start gap-2">
        <div class="min-w-0 flex-1">
          <h2 class="text-xl leading-tight font-bold [overflow-wrap:anywhere]">{{ line.name }}</h2>
          <p class="mt-1 text-sm text-muted">
            <span v-if="line.unit">{{ line.unit }}{{ t('order.summary.separator') }}</span>
            <span v-if="line.target.kind === 'request'">{{ t('office.notInCatalog') }}{{ t('order.summary.separator') }}</span>
            <span>{{ t('office.edit.ordered', { quantity: format.quantity(original) }) }}</span>
          </p>
        </div>
        <button
          type="button"
          class="pressable -mt-1 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-well"
          :aria-label="t('order.close')"
          @click="close"
        >
          <AppIcon name="close" />
        </button>
      </div>

      <template v-if="!removing">
        <div class="mt-4 grid gap-2" :class="needsPrice ? 'grid-cols-2' : 'grid-cols-1'">
          <button type="button" :class="[tileClass, tileState('quantity')]" :aria-pressed="field === 'quantity'" @click="field = 'quantity'">
            <span class="text-sm font-semibold text-muted">{{ t('office.edit.quantity') }}</span>
            <span class="tabular text-2xl font-bold">{{ format.quantity(quantity * 1000) }}</span>
          </button>
          <button v-if="needsPrice" type="button" :class="[tileClass, tileState('price')]" :aria-pressed="field === 'price'" @click="field = 'price'">
            <span class="text-sm font-semibold text-muted">{{ t('office.edit.unitPrice') }}</span>
            <span class="tabular text-2xl font-bold" :class="price === 0 ? 'text-faint' : ''">{{ format.money(price) }}</span>
          </button>
        </div>

        <template v-if="needsPrice">
          <fieldset v-if="line.target.kind === 'product'" class="mt-2">
            <legend class="sr-only">{{ t('office.edit.unitPrice') }}</legend>
            <label class="flex min-h-11 items-center gap-3">
              <input v-model="saveForClient" type="radio" :value="false" class="size-5 accent-brand" />
              <span>{{ t('office.edit.thisOrderOnly') }}</span>
            </label>
            <label class="flex min-h-11 items-center gap-3">
              <input v-model="saveForClient" type="radio" :value="true" class="size-5 accent-brand" />
              <span class="[overflow-wrap:anywhere]">{{ t('office.edit.saveForClient', { client: order.location.clientName }) }}</span>
            </label>
          </fieldset>
          <p v-else class="mt-2 text-sm text-muted">{{ t('office.edit.requestPriceNote') }}</p>
        </template>

        <p class="mt-3 flex items-baseline justify-between border-t border-line pt-3">
          <span class="text-sm text-muted">{{ t('office.edit.amount') }}</span>
          <span class="tabular text-xl font-bold">{{ amount === undefined ? t('order.noPrice') : format.money(amount) }}</span>
        </p>

        <p v-if="problem" class="mt-2 text-sm font-semibold text-problem" role="alert">{{ problem }}</p>

        <NumberPad
          v-if="isOpen"
          :key="`${opened}-${field}`"
          class="mt-3"
          :value="field === 'quantity' ? quantity : price"
          :max-digits="field === 'price' ? MAX_PRICE_DIGITS : undefined"
          :done-label="t('office.edit.save')"
          :busy-label="editLine.isPending.value ? t('office.edit.saving') : undefined"
          @change="type"
          @done="save"
          @cancel="close"
        />

        <button
          v-if="isRemoved"
          type="button"
          class="pressable mt-2 h-12 w-full rounded-xl font-semibold text-brand-text active:bg-brand-tint"
          @click="send(original)"
        >
          {{ t('office.edit.putBack', { quantity: format.quantity(original) }) }}
        </button>
        <button
          v-else
          type="button"
          class="pressable mt-2 h-12 w-full rounded-xl font-semibold text-problem active:bg-problem-tint"
          @click="removing = true"
        >
          {{ t('office.edit.remove') }}
        </button>
      </template>

      <form v-else class="mt-5" @submit.prevent="remove">
        <fieldset>
          <legend class="text-sm font-semibold">{{ t('office.edit.removeWhy') }}</legend>
          <label v-for="option in removalReasons" :key="option" class="mt-1 flex min-h-11 items-center gap-3">
            <input v-model="reason" type="radio" name="removal-reason" :value="option" class="size-5 accent-brand" />
            <span>{{ removalReasonLabel(t, option) }}</span>
          </label>
        </fieldset>
        <p v-if="problem" class="mt-3 text-sm font-semibold text-problem" role="alert">{{ problem }}</p>
        <div class="mt-5 flex flex-col gap-2">
          <button
            type="submit"
            class="pressable h-12 rounded-xl bg-problem font-bold text-ground active:opacity-90 disabled:opacity-50"
            :disabled="!reason || editLine.isPending.value"
          >
            {{ editLine.isPending.value ? t('office.edit.saving') : t('office.edit.removeConfirm') }}
          </button>
          <button type="button" class="pressable h-12 rounded-xl font-semibold text-muted active:bg-well" @click="removing = false">
            {{ t('office.edit.cancel') }}
          </button>
        </div>
      </form>
    </template>
  </dialog>
</template>
