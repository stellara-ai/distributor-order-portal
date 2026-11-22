<script setup lang="ts">
import { computed, ref, watch } from 'vue'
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
 * The usual quantity is grey; this order's quantity takes the business's colour.
 */
const props = defineProps<{
  product: Product
  quantity: Thousandths
  /** Undefined when this location has not ordered the product before. */
  usualQuantity?: Thousandths
  editing: boolean
  /** True once the business has photos: every row then keeps a photo slot so names line up. Tablets and desktops only; a phone keeps its room for the name. */
  showPhoto?: boolean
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

// A photo that fails to load leaves the empty tile, never a broken-image icon.
const photoFailed = ref(false)
watch(
  () => props.product.photo,
  () => (photoFailed.value = false),
)

function toggleEditing() {
  if (props.editing) emit('close')
  else emit('edit')
}
</script>

<template>
  <li
    class="border-b border-line px-4 py-2 desk:px-3"
    :class="editing ? 'bg-brand-tint' : 'bg-ground hover:bg-well'"
  >
    <div :class="rowGrid" class="min-h-11">
      <div class="olist-name flex min-w-0 items-start gap-3 py-1 md:items-center">
        <span v-if="showPhoto" class="mt-0.5 hidden size-12 shrink-0 overflow-hidden rounded-lg bg-well sm:block">
          <img
            v-if="product.photo && !photoFailed"
            :src="product.photo"
            alt=""
            width="48"
            height="48"
            loading="lazy"
            decoding="async"
            class="size-full object-cover"
            @error="photoFailed = true"
          />
        </span>
        <div class="min-w-0 flex-1">
          <p class="text-base leading-snug font-semibold [overflow-wrap:anywhere]">{{ name }}</p>
          <p class="olist-unit-inline mt-0.5 text-sm leading-snug text-muted [overflow-wrap:anywhere]">{{ unit }}</p>
          <!-- On a phone the price always has its own line, so every row reads the same way. -->
          <p
            class="olist-price-inline tabular text-[0.9375rem] leading-snug sm:hidden"
            :class="priced ? 'font-semibold text-ink' : 'text-muted'"
          >
            {{ price }}
          </p>
          <!-- Large text on a phone: the usual quantity moves here so the name keeps its room. -->
          <p v-if="usualQuantity !== undefined && usualQuantity > 0" class="olist-usual-inline tabular text-sm text-faint">
            {{ t('order.usualInline', { quantity: format.quantity(usualQuantity) }) }}
          </p>
        </div>
      </div>
      <p class="olist-unit-column text-sm leading-snug text-muted [overflow-wrap:anywhere]">{{ unit }}</p>
      <p
        class="olist-price-column tabular hidden text-right text-[0.9375rem] leading-snug sm:block"
        :class="priced ? 'font-semibold text-ink' : 'text-muted'"
      >
        {{ price }}
      </p>
      <p class="olist-usual tabular text-right text-[0.9375rem] text-faint">
        <span v-if="usualQuantity !== undefined && usualQuantity > 0">
          <span class="sr-only">{{ t('order.columns.usual') }}</span>
          {{ format.quantity(usualQuantity) }}
        </span>
      </p>
      <QuantityControl
        class="olist-quantity"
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
      class="mt-2 scroll-mt-16 scroll-mb-36 sm:ml-auto sm:max-w-80 desk:scroll-mb-6"
      @done="emit('close')"
      @cancel="emit('close')"
    />
  </li>
</template>
