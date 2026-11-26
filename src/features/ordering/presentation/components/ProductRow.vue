<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { Thousandths } from '@core/money'

import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import type { Product } from '../../model'
import NumberPad from '@/shared/NumberPad.vue'
import QuantityControl from './QuantityControl.vue'
import RemoveButton from './RemoveButton.vue'
import { rowGrid } from './rowGrid'

/**
 * One product, laid out the same on every screen: usual, search, review.
 * The usual quantity is grey, and a tap copies it into this order; this order's
 * quantity takes the business's colour.
 */
const props = defineProps<{
  product: Product
  quantity: Thousandths
  /** Undefined when this location has not ordered the product before. */
  usualQuantity?: Thousandths
  editing: boolean
  /** True once the business has photos: every row then keeps a photo slot so names line up. Tablets and desktops only; a phone keeps its room for the name. */
  showPhoto?: boolean
  /** While a send is being settled, or once the office invoiced it, the order cannot change; the frame above says why. */
  locked: boolean
  /** Why this line cannot be changed here: the office changed it on the order being changed. */
  heldNote?: string
  /** On Review: one tap takes it out of the order. */
  removable?: boolean
}>()

const emit = defineEmits<{ change: [quantity: Thousandths]; edit: []; close: []; remove: [] }>()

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

/**
 * The usual quantity is a button: one tap makes it this order's quantity. It rests
 * once the quantity is already the usual, and while a send is being settled.
 */
const usual = computed(() => (props.usualQuantity !== undefined && props.usualQuantity > 0 ? props.usualQuantity : undefined))
const canUseUsual = computed(() => usual.value !== undefined && props.quantity !== usual.value && !props.locked && !props.heldNote)
const useUsualLabel = computed(() =>
  usual.value === undefined ? undefined : t('order.useUsual', { product: name.value, quantity: format.quantity(usual.value) }),
)

/**
 * On a phone, a grey pill while a tap would do something, plain grey text while it rests.
 * Never the business's colour, which means "in this order". The pill is smaller than its
 * button, which is the target. On a tablet and a desk, the number is underlined text.
 */
const usualPill =
  'tabular inline-flex items-center justify-center px-2 text-muted underline-offset-4 hc:underline hc:decoration-dotted group-active:bg-brand-tint group-enabled:group-hover:bg-tap group-enabled:group-hover:text-ink transition-colors duration-150 group-disabled:text-faint group-disabled:no-underline max-sm:rounded-lg max-sm:group-enabled:bg-pill max-sm:group-enabled:text-ink max-sm:group-enabled:group-active:bg-brand-tint'

function useUsual() {
  if (usual.value !== undefined && canUseUsual.value) emit('change', usual.value)
}

function toggleEditing() {
  if (props.editing) emit('close')
  else emit('edit')
}
</script>

<template>
  <li
    class="ui-product-row border-b border-line px-4 py-2 max-sm:px-2.5 max-sm:py-1 last:border-b-0 sm:py-3 desk:px-4"
    :class="editing ? 'bg-brand-tint' : ''"
  >
    <div :class="rowGrid" class="min-h-11">
      <div class="olist-name flex min-w-0 items-start gap-3 py-0.5 sm:py-1 md:items-center">
        <span v-if="showPhoto" class="mt-0.5 hidden size-12 shrink-0 overflow-hidden rounded-lg bg-well ring-1 ring-line sm:block">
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
          <p class="text-base leading-snug font-semibold max-sm:text-[1rem] max-sm:leading-snug [overflow-wrap:anywhere]">{{ name }}</p>
          <!-- On a phone unit and price share a line, so more products fit; the price never breaks. -->
          <p class="olist-unit-inline mt-0.5 flex flex-wrap items-baseline gap-x-2 max-sm:gap-x-1.5 max-sm:tracking-[-0.02em] text-[0.8125rem] leading-snug text-muted sm:text-sm [overflow-wrap:anywhere]">
            <span class="min-w-0">{{ unit }}</span>
            <span class="olist-price-inline tabular text-[0.9375rem] whitespace-nowrap sm:hidden" :class="priced ? 'font-figure text-ink' : ''">{{ price }}</span>
          </p>
          <p v-if="heldNote" class="text-sm leading-snug font-semibold text-waiting">{{ heldNote }}</p>
          <!-- Large text on a phone: the usual quantity moves here so the name keeps its room. -->
          <button
            v-if="usual !== undefined"
            type="button"
            class="olist-usual-inline group pressable pressable-inside -mt-1 -mb-2 -ml-2 min-h-11 min-w-11 text-left"
            :aria-label="useUsualLabel"
            :disabled="!canUseUsual"
            @click="useUsual"
          >
            <span :class="usualPill" class="h-7 text-sm">{{ t('order.usualInline', { quantity: format.quantity(usual) }) }}</span>
          </button>
        </div>
        <RemoveButton v-if="removable" class="-my-1.5 -mr-1 self-center" :name="name" @remove="emit('remove')" />
      </div>
      <p class="olist-unit-column text-sm leading-snug text-muted [overflow-wrap:anywhere]">{{ unit }}</p>
      <p
        class="olist-price-column tabular hidden text-right text-[0.9375rem] leading-snug sm:block"
        :class="priced ? 'font-figure text-ink' : 'text-muted'"
      >
        {{ price }}
      </p>
      <div class="olist-usual">
        <button
          v-if="usual !== undefined"
          type="button"
          class="group pressable pressable-inside flex min-h-11 w-full min-w-11 items-center"
          :aria-label="useUsualLabel"
          :disabled="!canUseUsual"
          @click="useUsual"
        >
          <span :class="usualPill" class="h-8 w-full text-[0.9375rem] sm:h-11 sm:rounded-lg sm:px-0">{{ format.quantity(usual) }}</span>
        </button>
      </div>
      <QuantityControl
        class="olist-quantity"
        :quantity="quantity"
        :label="name"
        :editing="editing"
        :locked="locked || !!heldNote"
        @change="emit('change', $event)"
        @type="toggleEditing"
      />
    </div>
    <NumberPad
      v-if="editing && !heldNote"
      :value="Math.round(quantity / 1000)"
      @change="emit('change', $event * 1000)"
      class="mt-2 scroll-mt-16 scroll-mb-[var(--order-bar-room,9rem)] sm:ml-auto sm:max-w-80 desk:scroll-mb-6"
      @done="emit('close')"
      @cancel="emit('close')"
    />
  </li>
</template>
