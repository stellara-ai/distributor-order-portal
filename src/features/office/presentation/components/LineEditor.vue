<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { type Cents, lineAmount, type Thousandths } from '@core/money'
import { type AddedByOffice, canChangeOrder, type LineChange, type RemovalReason, removalReasons } from '@core/orderChanges'

import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import { MAX_PRICE_DIGITS } from '@/shared/keypad'
import NumberPad from '@/shared/NumberPad.vue'
import { removalReasonLabel } from '@/shared/removalReason'
import AppIcon from '@/shared/AppIcon.vue'
import type { Product } from '@/shared/catalogTypes'
import { isStale, useAddLine, useEditLine, useOfficeCatalogQuery } from '../../data/queries'
import type { LineTarget, OfficeNewLine } from '../../data/source'
import type { OfficeOrder } from '../../model'
import ProductPicker from './ProductPicker.vue'
import SubstituteCompare from './SubstituteCompare.vue'

/** One line as the editor shows it: a catalog product or a request, with what the chef ordered. */
export interface EditorLine {
  target: LineTarget
  name: string
  /** How it is sold; absent for a request. */
  unit?: string
  quantity: Thousandths
  unitPrice: Cents | null
  change?: LineChange
  added?: AddedByOffice
}

type Field = 'quantity' | 'price'

/**
 * Changes one line of an order: its quantity, a price when it has none, its removal
 * with a reason, or another product sent instead; and adds a product. The chef's number pad types into the field chosen above
 * it; a price fills from the right like a cash register, so 1, 2, 5, 0 is $12.50.
 * On a delivered order it only sets a price that is missing.
 * On a phone it rises from the bottom, under the thumb. The change is checked by
 * the shared rules where it is saved.
 */
const props = defineProps<{ order: OfficeOrder }>()

const { t, locale } = useI18n()
const lang = computed(() => locale.value as AppLocale)
const format = useFormat()
const editLine = useEditLine()
const addLine = useAddLine()
const busy = computed(() => editLine.isPending.value || addLine.isPending.value)

/** The product being added, instead of changing a line that is there. */
const adding = ref<OfficeNewLine['product']>()
/** The line a product is being chosen or added instead of. */
const replaced = ref<EditorLine>()
const picker = useTemplateRef('picker')
const picking = ref(false)
const catalog = useOfficeCatalogQuery(
  computed(() => props.order.locationId),
  picking,
)
/** What the line being replaced is listed under: its own kind of product is offered first. */
const category = computed(() => {
  const target = replaced.value?.target
  if (target?.kind !== 'product') return undefined
  const categoryId = catalog.data.value?.products.find((product) => product.id === target.productId)?.categoryId
  return catalog.data.value?.categories.find((item) => item.id === categoryId)
})
const taken = computed(() => new Set(props.order.lines.map((item) => item.productId)))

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

/** Delivered: a missing price can still be set, and nothing else. */
const priceOnly = computed(() => !adding.value && !canChangeOrder(props.order))
const original = computed(() => line.value?.change?.originalQuantity ?? line.value?.quantity ?? 0)
const needsPrice = computed(() => line.value?.unitPrice === null)
const isRemoved = computed(() => line.value?.quantity === 0)
const unitPrice = computed(() => (needsPrice.value ? (price.value > 0 ? price.value : undefined) : (line.value?.unitPrice ?? undefined)))
const amount = computed(() => (unitPrice.value === undefined ? undefined : lineAmount(unitPrice.value, priceOnly.value ? (line.value?.quantity ?? 0) : quantity.value * 1000)))

function open(target: EditorLine) {
  adding.value = undefined
  replaced.value = undefined
  revision.value = props.order.revision
  show(target)
}

/** Chooses a product to add, or to send instead of a line. */
function choose(instead?: EditorLine) {
  replaced.value = instead
  revision.value = props.order.revision
  picking.value = true
  picker.value?.open()
}

function pick(product: Product) {
  add({ kind: 'catalog', productId: product.id }, { target: { kind: 'product', productId: product.id }, name: product.name[lang.value], unit: product.unit[lang.value], unitPrice: product.unitPrice })
}

function pickNew(name: string) {
  add({ kind: 'new', name }, { target: { kind: 'request', requestId: '' }, name, unitPrice: null })
}

function add(product: OfficeNewLine['product'], shown: Omit<EditorLine, 'quantity'>) {
  picker.value?.close()
  adding.value = product
  // Four cases of 24 are not four cases of 40 lb: only the same unit keeps the quantity.
  const instead = replaced.value
  const sameUnit = instead?.unit !== undefined && instead.unit === shown.unit
  show({ ...shown, quantity: instead ? (sameUnit ? instead.quantity : 0) : 1000 })
}

function show(target: EditorLine) {
  line.value = target
  quantity.value = Math.round((target.quantity === 0 ? original.value : target.quantity) / 1000)
  price.value = 0
  // A line without a price is opened to price it, so the pad starts there, unless the quantity is still to be asked.
  field.value = target.unitPrice === null && quantity.value > 0 && !(adding.value && !replaced.value) ? 'price' : 'quantity'
  saveForClient.value = false
  removing.value = false
  reason.value = undefined
  problem.value = undefined
  editLine.reset()
  addLine.reset()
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
  if (!line.value || busy.value) return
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

async function saveAdded(product: OfficeNewLine['product']) {
  if (busy.value) return
  if (quantity.value === 0) {
    field.value = 'quantity'
    problem.value = t('office.edit.quantityNeeded')
    return
  }
  try {
    await addLine.mutateAsync({
      reference: props.order.reference,
      revision: revision.value,
      line: {
        product,
        quantity: quantity.value * 1000,
        ...(needsPrice.value && unitPrice.value !== undefined ? { unitPrice: unitPrice.value } : {}),
        savePriceForClient: product.kind === 'catalog' && saveForClient.value,
        ...(replaced.value ? { substitutes: replaced.value.target } : {}),
      },
    })
    close()
  } catch (error) {
    problem.value = isStale(error) ? t('office.edit.stale') : t('office.edit.failed')
  }
}

function save() {
  problem.value = undefined
  if (adding.value) return saveAdded(adding.value)
  if (priceOnly.value) {
    if (unitPrice.value === undefined) problem.value = t('office.edit.priceNeeded')
    else if (line.value) send(line.value.quantity, { unitPrice: unitPrice.value })
    return
  }
  // A quantity of zero is a removal, which needs its reason.
  if (quantity.value === 0) return startRemoving()
  send(quantity.value * 1000, needsPrice.value && unitPrice.value !== undefined ? { unitPrice: unitPrice.value } : {})
}

/** A line the kitchen asked for needs a reason; the office's own just goes. */
function startRemoving() {
  if (line.value?.added) send(0)
  else removing.value = true
}

function remove() {
  if (reason.value === 'substitution') substitute()
  else if (reason.value) send(0, { reason: reason.value })
}

/** Nothing changes until a product is chosen and added. */
function substitute() {
  const instead = line.value
  if (!instead) return
  close()
  choose(instead)
}

const tileClass = 'pressable flex min-h-18 min-w-0 flex-col justify-center rounded-xl border-2 px-3 py-2 text-left'
function tileState(which: Field) {
  return field.value === which ? 'border-brand bg-brand-tint' : 'border-line active:bg-well'
}

defineExpose({ open, choose })
</script>

<template>
  <dialog
    ref="dialog"
    class="m-0 mt-auto max-h-[94dvh] w-full max-w-none rounded-t-2xl bg-ground px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] text-ink outline-none shadow-float backdrop:bg-black/45 sm:m-auto sm:max-w-md sm:rounded-2xl sm:p-5"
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
            <span v-if="adding && replaced">{{ t('office.edit.insteadOf', { product: replaced.name }) }}</span>
            <span v-else-if="!adding && !line.added">{{ t('office.edit.ordered', { quantity: format.quantity(original) }) }}</span>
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
        <div class="mt-4 grid gap-2" :class="needsPrice && !priceOnly ? 'grid-cols-2' : 'grid-cols-1'">
          <button v-if="!priceOnly" type="button" :class="[tileClass, tileState('quantity')]" :aria-pressed="field === 'quantity'" @click="field = 'quantity'">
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
              <input v-model="saveForClient" type="radio" :value="false" class="size-5 shrink-0 accent-brand" />
              <span>{{ t('office.edit.thisOrderOnly') }}</span>
            </label>
            <label class="flex min-h-11 items-center gap-3">
              <input v-model="saveForClient" type="radio" :value="true" class="size-5 shrink-0 accent-brand" />
              <span class="[overflow-wrap:anywhere]">{{ t('office.edit.saveForClient', { client: order.location.clientName }) }}</span>
            </label>
          </fieldset>
          <p v-else class="mt-2 text-sm text-muted">{{ t('office.edit.requestPriceNote') }}</p>
        </template>

        <SubstituteCompare
          v-if="adding && replaced"
          :before="replaced"
          :now="{ quantity: quantity * 1000, unit: line.unit, unitPrice: unitPrice ?? null }"
        />
        <p v-else class="mt-3 flex items-baseline justify-between border-t border-line pt-3">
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
          :done-label="!adding ? t('office.edit.save') : replaced ? t('office.edit.substitute') : t('office.edit.add')"
          :busy-label="busy ? t('office.edit.saving') : undefined"
          @change="type"
          @done="save"
          @cancel="close"
        />

        <button
          v-if="isRemoved && !adding && !priceOnly"
          type="button"
          class="pressable mt-2 h-12 w-full rounded-xl font-semibold text-brand-text active:bg-brand-tint"
          @click="send(original)"
        >
          {{ t('office.edit.putBack', { quantity: format.quantity(original) }) }}
        </button>
        <div v-else-if="!adding && !priceOnly" class="mt-2 flex gap-2">
          <!-- The office's own line stands for nothing the kitchen asked for: it just goes. -->
          <button
            v-if="!line.added"
            type="button"
            class="pressable flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 font-semibold text-brand-text active:bg-brand-tint"
            :disabled="busy"
            @click="substitute"
          >
            <AppIcon name="repeat" :size="20" class="shrink-0" />
            <span>{{ t('office.edit.substitute') }}</span>
          </button>
          <button
            type="button"
            class="pressable min-h-12 flex-1 rounded-xl px-2 font-semibold text-problem active:bg-problem-tint"
            :disabled="busy"
            @click="startRemoving"
          >
            {{ t('office.edit.remove') }}
          </button>
        </div>
      </template>

      <form v-else class="mt-5" @submit.prevent="remove">
        <fieldset>
          <legend class="text-sm font-semibold">{{ t('office.edit.removeWhy') }}</legend>
          <label v-for="option in removalReasons" :key="option" class="mt-1 flex min-h-11 items-center gap-3">
            <input v-model="reason" type="radio" name="removal-reason" :value="option" class="size-5 shrink-0 accent-brand" />
            <span>{{ removalReasonLabel(t, option) }}</span>
          </label>
        </fieldset>
        <p v-if="problem" class="mt-3 text-sm font-semibold text-problem" role="alert">{{ problem }}</p>
        <div class="mt-5 flex flex-col gap-2">
          <button
            type="submit"
            class="pressable h-12 rounded-xl font-bold active:opacity-90 disabled:opacity-50"
            :class="reason === 'substitution' ? 'bg-brand text-on-brand' : 'bg-problem text-ground'"
            :disabled="!reason || busy"
          >
            {{ busy ? t('office.edit.saving') : reason === 'substitution' ? t('office.edit.chooseSubstitute') : t('office.edit.removeConfirm') }}
          </button>
          <button type="button" class="pressable h-12 rounded-xl font-semibold text-muted active:bg-well" @click="removing = false">
            {{ t('office.edit.cancel') }}
          </button>
        </div>
      </form>
    </template>
  </dialog>
  <ProductPicker
    ref="picker"
    :title="replaced ? t('office.picker.substitute', { product: replaced.name }) : t('office.picker.add')"
    :products="catalog.data.value?.products"
    :failed="catalog.isError.value"
    :taken="taken"
    :category="category"
    @pick="pick"
    @pick-new="pickNew"
    @retry="catalog.refetch"
  />
</template>
