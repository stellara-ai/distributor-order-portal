<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import type { Thousandths } from '@core/money'

import { useFormat } from '@/shared/format'
import { MAX_DIGITS } from '@/shared/keypad'
import AppIcon from '@/shared/AppIcon.vue'
import { typesIn } from '@/shared/pointer'

/**
 * How many, as one pill (owner, 2026-12-12): minus, the number, plus, with no lines between; grey with a
 * muted nought and minus off at nought, a light tint of the main color once in the order. One shape in
 * three sizes, measured in the chosen text size: 46 × 148 on a phone and a tablet, growing with larger
 * text (about 52 × 180 at the largest), and 40 × 132 on a desk. Pressing the number types one: on a touch
 * screen the number pad below opens; with a mouse and keyboard the number is itself a text field, which
 * shows a field of its own, ringed in the main color, with its caret, while it is typed in.
 */
const props = defineProps<{
  quantity: Thousandths
  /** What is being counted, for screen readers: a product or a request. */
  label: string
  editing?: boolean
  /** It cannot change: a send is being settled, the order is closed, or this line is the office's. */
  locked?: boolean
  /** On a desk's picture card: across the card's width, the same pill otherwise (owner, 2026-12-12). */
  fill?: boolean
}>()

const emit = defineEmits<{ change: [quantity: Thousandths]; type: [] }>()

const { t } = useI18n()
const format = useFormat()

const step = 1000
const inOrder = computed(() => props.quantity > 0)
const key =
  'pressable flex size-[2.875rem] items-center justify-center rounded-full transition-colors duration-150 ease-out motion-reduce:transition-none active:bg-ink/10 disabled:text-off desk:size-9 desk:hover:bg-ink/5 desk:[&>svg]:size-[1.0625rem]'
/** Typing in, a field of its own inside the pill, clear of the buttons: the ground's color, a ring in the main color. */
const typingSurface = 'bg-ground ring-2 ring-brand-text'

function decrease() {
  emit('change', Math.max(0, props.quantity - step))
}

function increase() {
  emit('change', props.quantity + step)
}

/**
 * With a mouse and keyboard: what is typed, shown as typed until the field is left, so the caret never
 * jumps; each change counts at once, as the pad's keys do. Its digits only, at most the pad's.
 */
const field = useTemplateRef('field')
const typed = ref<string>()
let fresh = false
function begin() {
  typed.value = format.quantity(props.quantity)
  fresh = true
  field.value?.select()
  if (!props.editing) emit('type')
}
/** The first press on the field selects its number to type over; later ones place the caret. */
function keepSelection(event: MouseEvent) {
  if (!fresh) return
  fresh = false
  event.preventDefault()
}
function input(event: Event) {
  fresh = false
  const target = event.target as HTMLInputElement
  const all = target.value.replace(/\D/g, '')
  const digits = all.slice(0, MAX_DIGITS)
  // Past the most the pad takes, the field shows what counts, never more than is ordered.
  if (all.length > MAX_DIGITS) target.value = digits
  typed.value = target.value
  emit('change', (digits === '' ? 0 : Number(digits)) * step)
}
function end() {
  typed.value = undefined
  fresh = false
  if (props.editing) emit('type')
}
</script>

<template>
  <div
    class="grid h-[2.875rem] w-[9.25rem] grid-cols-[2.875rem_minmax(0,1fr)_2.875rem] items-center rounded-full transition-colors duration-150 ease-out motion-reduce:transition-none desk:h-10 desk:grid-cols-[2.25rem_minmax(0,1fr)_2.25rem]"
    :class="[inOrder ? 'bg-brand-tint' : 'bg-well', fill ? 'desk:w-full' : 'desk:mx-auto desk:w-[8.25rem]']"
  >
    <button
      type="button"
      :class="[key, inOrder ? 'text-brand-text' : 'text-muted']"
      :aria-label="t('order.decrease', { product: label })"
      :disabled="quantity === 0 || locked"
      @click="decrease"
    >
      <AppIcon name="minus" :size="20" />
    </button>
    <input
      v-if="typesIn"
      ref="field"
      type="text"
      inputmode="numeric"
      autocomplete="off"
      class="tabular mx-0.5 h-8 min-w-0 cursor-text rounded-md bg-transparent px-1 text-center text-lg caret-ink outline-none selection:bg-brand-tint selection:text-ink disabled:cursor-default disabled:opacity-60 desk:text-[0.9375rem]"
      :class="[
        inOrder ? 'font-medium text-brand-text' : 'font-normal text-muted',
        typed !== undefined ? [typingSurface, 'text-ink'] : 'hover:bg-ink/5',
      ]"
      :value="typed ?? format.quantity(quantity)"
      :aria-label="t('order.typeQuantity', { product: label, quantity: format.quantity(quantity) })"
      :disabled="locked"
      @focus="begin"
      @mouseup="keepSelection"
      @input="input"
      @blur="end"
      @keydown.enter.prevent="field?.blur()"
      @keydown.esc.prevent="field?.blur()"
    />
    <button
      v-else
      type="button"
      class="pressable tabular mx-0.5 flex h-9 min-w-0 items-center justify-center rounded-md text-lg disabled:opacity-60 desk:h-8 desk:text-[0.9375rem]"
      :class="[inOrder ? 'font-medium text-brand-text' : 'font-normal text-muted', editing ? [typingSurface, 'text-ink'] : 'active:bg-ink/10']"
      :aria-label="t('order.typeQuantity', { product: label, quantity: format.quantity(quantity) })"
      :aria-expanded="editing"
      :disabled="locked"
      @click="emit('type')"
    >
      {{ format.quantity(quantity) }}
    </button>
    <button
      type="button"
      :class="[key, inOrder ? 'text-brand-text' : 'text-ink']"
      :aria-label="t('order.increase', { product: label })"
      :disabled="locked"
      @click="increase"
    >
      <AppIcon name="plus" :size="20" />
    </button>
  </div>
</template>
