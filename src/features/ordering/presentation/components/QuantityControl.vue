<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { Thousandths } from '@core/money'

import { useFormat } from '@/shared/format'
import AppIcon from '@/shared/AppIcon.vue'
import { useOrderLocked } from '../views/sendState'

const props = defineProps<{
  quantity: Thousandths
  /** What is being counted, for screen readers: a product or a request. */
  label: string
  editing?: boolean
  /** This line alone cannot be changed here. */
  held?: boolean
}>()

const emit = defineEmits<{ change: [quantity: Thousandths]; type: [] }>()

const { t } = useI18n()
const format = useFormat()
// While a send is being settled the order cannot change; the frame above says why.
const orderLocked = useOrderLocked()
const locked = computed(() => orderLocked.value || props.held)

const step = 1000

function decrease() {
  emit('change', Math.max(0, props.quantity - step))
}

function increase() {
  emit('change', props.quantity + step)
}
</script>

<template>
  <div class="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center gap-1">
    <button
      type="button"
      class="pressable flex size-11 items-center justify-center rounded-lg border border-key-edge text-ink active:bg-tap disabled:border-transparent disabled:bg-transparent disabled:text-off"
      :class="editing ? 'bg-chosen' : 'bg-key'"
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
      :class="editing ? 'bg-chosen' : 'bg-key'"
      :aria-label="t('order.increase', { product: label })"
      :disabled="locked"
      @click="increase"
    >
      <AppIcon name="plus" :size="22" />
    </button>
  </div>
</template>
