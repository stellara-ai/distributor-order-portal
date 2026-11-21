<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { type Cents, lineAmount, parseMoney, parseQuantity, type Thousandths } from '@core/money'
import { type LineChange, type RemovalReason, removalReasons } from '@core/orderChanges'

import { useFormat } from '@/app/format'
import { removalReasonLabel } from '@/features/ordering/presentation/removalReason'
import AppIcon from '@/shared/AppIcon.vue'
import { useEditLine } from '../data/queries'
import type { LineTarget } from '../data/source'
import type { OfficeOrder } from '../model'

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

/**
 * Changes one line of an order: its quantity, a price when it has none, or its
 * removal with a reason. What the chef ordered stays in view. The change is checked
 * by the shared rules where it is saved; this window only reads what was typed.
 */
const props = defineProps<{ order: OfficeOrder }>()

const { t } = useI18n()
const format = useFormat()
const editLine = useEditLine()

const dialog = ref<HTMLDialogElement>()
const quantityInput = ref<HTMLInputElement>()
const line = ref<EditorLine>()
const quantityText = ref('')
const priceText = ref('')
const saveForClient = ref(false)
const removing = ref(false)
const reason = ref<RemovalReason>()
const problem = ref<string>()

const original = computed(() => line.value?.change?.originalQuantity ?? line.value?.quantity ?? 0)
const needsPrice = computed(() => line.value?.unitPrice === null)
const isRemoved = computed(() => line.value?.quantity === 0)

function plain(quantity: Thousandths): string {
  return String(quantity / 1000)
}

function readQuantity(): Thousandths | undefined {
  try {
    return parseQuantity(quantityText.value)
  } catch {
    return undefined
  }
}

function readPrice(): Cents | undefined {
  if (!priceText.value.trim()) return undefined
  try {
    const cents = parseMoney(priceText.value)
    return cents > 0 ? cents : undefined
  } catch {
    return undefined
  }
}

const amount = computed(() => {
  const quantity = readQuantity()
  const price = needsPrice.value ? readPrice() : line.value?.unitPrice
  return quantity === undefined || price === undefined || price === null ? undefined : lineAmount(price, quantity)
})

async function open(target: EditorLine) {
  line.value = target
  quantityText.value = plain(target.quantity === 0 ? original.value : target.quantity)
  priceText.value = ''
  saveForClient.value = false
  removing.value = false
  reason.value = undefined
  problem.value = undefined
  editLine.reset()
  dialog.value?.showModal()
  await nextTick()
  quantityInput.value?.select()
}

function step(by: number) {
  const current = readQuantity() ?? 0
  quantityText.value = plain(Math.max(0, current + by * 1000))
}

async function send(quantity: Thousandths, extra: { reason?: RemovalReason; unitPrice?: Cents } = {}) {
  if (!line.value) return
  try {
    await editLine.mutateAsync({
      reference: props.order.reference,
      edit: {
        target: line.value.target,
        quantity,
        ...extra,
        savePriceForClient: extra.unitPrice !== undefined && line.value.target.kind === 'product' && saveForClient.value,
      },
    })
    dialog.value?.close()
  } catch {
    problem.value = t('office.edit.failed')
  }
}

function save() {
  problem.value = undefined
  const quantity = readQuantity()
  if (quantity === undefined) {
    problem.value = t('office.edit.invalidQuantity')
    return
  }
  // A quantity of zero is a removal, which needs its reason.
  if (quantity === 0) {
    removing.value = true
    return
  }
  const unitPrice = needsPrice.value ? readPrice() : undefined
  if (needsPrice.value && priceText.value.trim() && unitPrice === undefined) {
    problem.value = t('office.edit.invalidPrice')
    return
  }
  send(quantity, unitPrice === undefined ? {} : { unitPrice })
}

function remove() {
  if (reason.value) send(0, { reason: reason.value })
}

defineExpose({ open })
</script>

<template>
  <dialog
    ref="dialog"
    class="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-ground p-5 text-ink backdrop:bg-black/55"
    :aria-label="line?.name"
  >
    <template v-if="line">
      <h2 class="text-xl leading-tight font-bold [overflow-wrap:anywhere]">{{ line.name }}</h2>
      <p class="mt-1 text-sm text-muted">
        <span v-if="line.unit">{{ line.unit }}{{ t('order.summary.separator') }}</span>
        <span v-if="line.target.kind === 'request'">{{ t('office.notInCatalog') }}{{ t('order.summary.separator') }}</span>
        <span>{{ t('office.edit.ordered', { quantity: format.quantity(original) }) }}</span>
      </p>

      <form v-if="!removing" class="mt-5" novalidate @submit.prevent="save">
        <label for="line-quantity" class="text-sm font-semibold">{{ t('office.edit.quantity') }}</label>
        <div class="mt-1.5 grid grid-cols-[3rem_minmax(0,1fr)_3rem] gap-2">
          <button
            type="button"
            class="pressable flex h-12 items-center justify-center rounded-lg border border-line-strong active:bg-well"
            :aria-label="t('office.edit.less')"
            @click="step(-1)"
          >
            <AppIcon name="minus" />
          </button>
          <input
            id="line-quantity"
            ref="quantityInput"
            v-model="quantityText"
            inputmode="decimal"
            autocomplete="off"
            class="tabular h-12 min-w-0 rounded-lg border border-line-strong bg-ground px-3 text-center text-xl font-bold"
          />
          <button
            type="button"
            class="pressable flex h-12 items-center justify-center rounded-lg border border-line-strong active:bg-well"
            :aria-label="t('office.edit.more')"
            @click="step(1)"
          >
            <AppIcon name="plus" />
          </button>
        </div>

        <template v-if="needsPrice">
          <label for="line-price" class="mt-4 block text-sm font-semibold">{{ t('office.edit.unitPrice') }}</label>
          <input
            id="line-price"
            v-model="priceText"
            inputmode="decimal"
            autocomplete="off"
            placeholder="0.00"
            class="tabular mt-1.5 h-12 w-full rounded-lg border border-line-strong bg-ground px-3 text-lg"
          />
          <fieldset v-if="line.target.kind === 'product'" class="mt-3 space-y-1">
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

        <p v-if="amount !== undefined" class="mt-4 flex items-baseline justify-between border-t border-line pt-3">
          <span class="text-sm text-muted">{{ t('office.edit.amount') }}</span>
          <span class="tabular text-xl font-bold">{{ format.money(amount) }}</span>
        </p>

        <p v-if="problem" class="mt-3 text-sm font-semibold text-problem" role="alert">{{ problem }}</p>

        <div class="mt-5 flex flex-col gap-2">
          <button
            type="submit"
            class="pressable h-12 rounded-xl bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60"
            :disabled="editLine.isPending.value"
          >
            {{ editLine.isPending.value ? t('office.edit.saving') : t('office.edit.save') }}
          </button>
          <button
            v-if="isRemoved"
            type="button"
            class="pressable h-12 rounded-xl border border-line-strong font-semibold active:bg-well"
            @click="send(original)"
          >
            {{ t('office.edit.putBack', { quantity: format.quantity(original) }) }}
          </button>
          <button
            v-else
            type="button"
            class="pressable h-12 rounded-xl font-semibold text-problem active:bg-problem-tint"
            @click="removing = true"
          >
            {{ t('office.edit.remove') }}
          </button>
          <button type="button" class="pressable h-12 rounded-xl font-semibold text-muted active:bg-well" @click="dialog?.close()">
            {{ t('office.edit.cancel') }}
          </button>
        </div>
      </form>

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
