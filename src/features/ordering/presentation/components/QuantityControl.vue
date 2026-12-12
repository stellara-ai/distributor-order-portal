<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { Thousandths } from '@core/money'

import { useFormat } from '@/shared/format'
import AppIcon from '@/shared/AppIcon.vue'

const props = defineProps<{
  quantity: Thousandths
  /** What is being counted, for screen readers: a product or a request. */
  label: string
  editing?: boolean
  /** It cannot change: a send is being settled, the order is closed, or this line is the office's. */
  locked?: boolean
  /** On a desk's list: one quiet pill, grey at nought, tinted once in the order (owner, 2026-12-12). */
  pill?: boolean
}>()

const emit = defineEmits<{ change: [quantity: Thousandths]; type: [] }>()

const { t } = useI18n()
const format = useFormat()

const step = 1000
// Desk only, so a phone's and a tablet's buttons stay as they are.
const pillKey = 'desk:size-10 desk:rounded-full desk:border-0 desk:bg-transparent desk:transition-colors desk:duration-150 desk:ease-out desk:hover:bg-ink/5 desk:disabled:bg-transparent desk:[&>svg]:size-[1.125rem]'

function decrease() {
  emit('change', Math.max(0, props.quantity - step))
}

function increase() {
  emit('change', props.quantity + step)
}
</script>

<template>
  <div
    class="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center gap-1"
    :class="pill ? [editing ? 'desk:ring-2 desk:ring-brand-text' : '', 'desk:mx-auto desk:h-10 desk:w-[8.25rem] desk:grid-cols-[2.5rem_minmax(0,1fr)_2.5rem] desk:gap-0 desk:rounded-full desk:transition-colors desk:duration-150 desk:ease-out motion-reduce:transition-none', quantity > 0 ? 'desk:bg-brand-tint' : 'desk:bg-well'] : ''"
  >
    <button
      type="button"
      class="pressable flex size-11 items-center justify-center rounded-lg border border-key-edge text-ink active:bg-tap disabled:border-transparent disabled:bg-transparent disabled:text-off"
      :class="[editing ? 'bg-chosen' : 'bg-key', pill ? [pillKey, quantity > 0 ? 'desk:text-brand-text' : 'desk:text-muted'] : '']"
      :aria-label="t('order.decrease', { product: label })"
      :disabled="quantity === 0 || locked"
      @click="decrease"
    >
      <AppIcon name="minus" :size="22" />
    </button>
    <button
      type="button"
      class="pressable tabular flex h-11 items-center justify-center rounded-lg disabled:opacity-60"
      :class="[
        // 1,000 and up: a fixed size that always fits between the buttons, at every text size.
        quantity >= 1_000_000 ? 'text-[17px] tracking-tight' : 'text-xl',
        quantity > 0 ? 'font-strong text-brand-text' : 'font-medium text-faint',
        editing ? 'bg-chosen ring-2 ring-brand-text' : 'active:bg-well',
        pill ? ['desk:h-10 desk:rounded-full desk:text-[0.9375rem] desk:tracking-normal desk:ring-0 desk:bg-transparent', quantity > 0 ? 'desk:font-medium' : 'desk:font-normal desk:text-muted'] : '',
      ]"
      :aria-label="t('order.typeQuantity', { product: label, quantity: format.quantity(quantity) })"
      :aria-expanded="editing"
      :disabled="locked"
      @click="emit('type')"
    >
      {{ format.quantity(quantity) }}
    </button>
    <button
      type="button"
      class="pressable flex size-11 items-center justify-center rounded-lg border border-key-edge text-ink active:bg-tap disabled:border-transparent disabled:bg-transparent disabled:text-off"
      :class="[editing ? 'bg-chosen' : 'bg-key', pill ? [pillKey, quantity > 0 ? 'desk:text-brand-text' : 'desk:text-ink'] : '']"
      :aria-label="t('order.increase', { product: label })"
      :disabled="locked"
      @click="increase"
    >
      <AppIcon name="plus" :size="22" />
    </button>
  </div>
</template>
