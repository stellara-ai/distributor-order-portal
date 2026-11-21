<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { Thousandths } from '@core/money'

import { useFormat } from '@/app/format'
import type { AppLocale } from '@/app/i18n'
import type { Product } from '../model'
import NumberPad from './NumberPad.vue'
import QuantityControl from './QuantityControl.vue'
import { rowGrid } from './rowGrid'

/**
 * One product, laid out the same on every screen: usual, search, review.
 * Last time's quantity is grey; this order's quantity takes the business's colour.
 */
const props = defineProps<{
  product: Product
  quantity: Thousandths
  /** Undefined when this location has not ordered the product before. */
  lastQuantity?: Thousandths
  editing: boolean
}>()

const emit = defineEmits<{ change: [quantity: Thousandths]; edit: []; close: [] }>()

const { t, locale } = useI18n()
const format = useFormat()

const name = computed(() => props.product.name[locale.value as AppLocale])
const unit = computed(() => props.product.unit[locale.value as AppLocale])
const price = computed(() =>
  props.product.unitPrice === null ? t('order.noPrice') : format.money(props.product.unitPrice),
)
const priced = computed(() => props.product.unitPrice !== null)

function toggleEditing() {
  if (props.editing) emit('close')
  else emit('edit')
}
</script>

<template>
  <li
    class="border-b border-line px-4 py-2 lg:px-3"
    :class="editing ? 'bg-brand-tint' : 'bg-ground'"
  >
    <div :class="rowGrid" class="min-h-11">
      <div class="min-w-0 py-1">
        <p class="text-base leading-snug font-semibold [overflow-wrap:anywhere]">{{ name }}</p>
        <p class="mt-0.5 text-sm leading-snug text-muted [overflow-wrap:anywhere] md:hidden">{{ unit }}</p>
        <!-- On a phone the price always has its own line, so every row reads the same way. -->
        <p
          class="tabular text-[15px] leading-snug sm:hidden"
          :class="priced ? 'font-semibold text-ink' : 'text-muted'"
        >
          {{ price }}
        </p>
      </div>
      <p class="hidden text-sm leading-snug text-muted [overflow-wrap:anywhere] md:block">{{ unit }}</p>
      <p
        class="tabular hidden text-right text-[15px] leading-snug sm:block"
        :class="priced ? 'font-semibold text-ink' : 'text-muted'"
      >
        {{ price }}
      </p>
      <p class="tabular text-right text-[15px] text-faint">
        <span v-if="lastQuantity !== undefined && lastQuantity > 0">
          <span class="sr-only">{{ t('order.columns.last') }}</span>
          {{ format.quantity(lastQuantity) }}
        </span>
      </p>
      <QuantityControl
        :quantity="quantity"
        :label="name"
        :editing="editing"
        @change="emit('change', $event)"
        @type="toggleEditing"
      />
    </div>
    <NumberPad
      v-if="editing"
      :value="Math.round(quantity / 1000)"
      @change="emit('change', $event * 1000)"
      @done="emit('close')"
    />
  </li>
</template>
