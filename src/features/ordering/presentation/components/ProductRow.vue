<script setup lang="ts">
import { lineAmount, type Thousandths } from '@core/money'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import NumberPad from '@/shared/NumberPad.vue'
import ProductPlaceholder from '@/shared/ProductPlaceholder.vue'
import { typesIn } from '@/shared/pointer'
import QuantityControl from './QuantityControl.vue'
import RemoveButton from './RemoveButton.vue'
import { type ProductLineProps, useProductLine } from './productLine'
import { rowGrid } from './rowGrid'

/**
 * One product, laid out the same on every screen: usual, search, review.
 * The usual quantity is grey, and a tap copies it into this order; this order's
 * quantity takes the business's color. On a phone the name has the whole first
 * line; the second holds the unit and price at the left and the controls at the
 * right (decided 2026-12-01: names never squeezed beside the controls).
 */
const props = defineProps<
  ProductLineProps & {
    /** True once the business shows photos. A product without one shows the placeholder drawing (owner, 2026-12-12). Small on a phone, larger from a tablet. */
    showPhoto?: boolean
    /** On Review: one tap takes it out of the order. */
    removable?: boolean
    /** Review on a desk (owner, 2026-12-12): the unit under the name, then the line's subtotal and its bin at the end. */
    checkout?: boolean
  }
>()

const emit = defineEmits<{ change: [quantity: Thousandths]; edit: []; close: []; remove: [] }>()

const { name, unit, description, price, priced, photoFailed, usual, canUseUsual, useUsualLabel, useUsual, toggleEditing, format } = useProductLine(props, emit)
const { t } = useI18n()
/** Worked out as the order panel and the total do (lineAmount), never apart from them; a product the office has not priced has none. */
const subtotal = computed(() => (props.product.unitPrice === null ? undefined : format.money(lineAmount(props.product.unitPrice, props.quantity))))

/**
 * On a phone, quiet grey text with a repeat mark, no box, so it never competes with the
 * quantity's buttons; still a 44-point target.
 * Never the business's color, which means "in this order". The pill is smaller than its
 * button, which is the target. On a tablet and a desk, the number is underlined text.
 */
const usualPill =
  'tabular inline-flex items-center justify-center px-2 text-muted underline-offset-4 hc:underline hc:decoration-dotted group-active:bg-brand-tint group-enabled:group-hover:bg-tap group-enabled:group-hover:text-ink transition-colors duration-150 group-disabled:text-faint group-disabled:no-underline max-sm:rounded-lg max-sm:group-enabled:group-active:bg-brand-tint'
</script>

<template>
  <li
    class="ui-product-row border-b border-line px-4 py-2 max-sm:px-2.5 max-sm:py-1 last:border-b-0 sm:py-3 desk:px-3 desk:py-2.5 desk:transition-colors desk:duration-150 desk:ease-out desk:hover:bg-well/60"
    :class="editing ? 'bg-brand-tint' : ''"
  >
    <div :class="[rowGrid, checkout ? 'olist-checkout' : '']" class="min-h-11">
      <div class="olist-name flex min-w-0 items-start gap-3 py-0.5 sm:py-1 md:items-center desk:py-0">
        <!-- Where the business shows photos, every row has its tile: the photo, or the placeholder drawing (owner, 2026-12-12; it replaced the empty space). -->
        <span v-if="showPhoto" class="mt-0.5 block size-9 shrink-0 overflow-hidden rounded-md bg-well ring-1 ring-line sm:size-12 sm:rounded-lg desk:mt-0 desk:size-11">
          <img
            v-if="product.photo?.trim() && !photoFailed"
            :src="product.photo"
            alt=""
            width="48"
            height="48"
            loading="lazy"
            decoding="async"
            class="size-full object-cover"
            @error="photoFailed = true"
          />
          <ProductPlaceholder v-else scale="thumb" />
        </span>
        <div class="min-w-0 flex-1">
          <p class="text-base leading-snug font-semibold break-words max-sm:text-[1rem] max-sm:leading-snug desk:text-[0.9375rem] desk:font-medium hc:font-semibold">{{ name }}</p>
          <!-- What the business says about it: one line beside the controls from a tablet up, whole on hover; a phone keeps the list short. -->
          <p v-if="description" class="mt-0.5 line-clamp-1 text-sm leading-snug text-muted max-sm:hidden" :class="checkout ? 'desk:hidden' : ''" :title="description">{{ description }}</p>
          <!-- On a phone unit and price share a line, so more products fit; the price never breaks. -->
          <p class="olist-unit-inline mt-0.5 flex flex-wrap max-sm:hidden! items-baseline gap-x-2 max-sm:gap-x-1.5 max-sm:tracking-[-0.02em] text-[0.8125rem] leading-snug text-muted break-words sm:text-sm">
            <span class="min-w-0">{{ unit }}</span>
            <span class="olist-price-inline tabular text-[0.9375rem] whitespace-nowrap sm:hidden" :class="priced ? 'font-figure text-ink' : ''">{{ price }}</span>
          </p>
          <p v-if="heldNote" class="text-sm leading-snug font-semibold text-waiting">{{ heldNote }}</p>
        </div>
        <RemoveButton v-if="removable" class="-my-1.5 -mr-1 self-center max-sm:hidden" :class="checkout ? 'desk:hidden' : ''" :name="name" @remove="emit('remove')" />
      </div>
      <!-- On a phone the second line starts with taking it out (on Review), then the unit and price; the controls end it. -->
      <div class="olist-meta flex min-w-0 items-center gap-1.5 sm:hidden">
        <RemoveButton v-if="removable" class="-ml-1.5 shrink-0" :name="name" @remove="emit('remove')" />
        <p class="flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-[0.8125rem] leading-snug text-muted break-words">
          <span class="min-w-0">{{ unit }}</span>
          <span class="tabular text-[0.9375rem] whitespace-nowrap" :class="priced ? 'font-figure text-ink' : ''">{{ price }}</span>
        </p>
      </div>
      <p class="olist-unit-column text-sm leading-snug text-muted [overflow-wrap:anywhere] desk:text-[0.8125rem]">{{ unit }}</p>
      <p
        class="olist-price-column tabular hidden text-right text-[0.9375rem] leading-snug sm:block desk:text-sm desk:font-medium"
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
          <!-- On a phone there is no column heading, so the pill says what it is. -->
          <span :class="usualPill" class="h-11 w-full text-[0.9375rem] whitespace-nowrap sm:rounded-lg sm:px-0 desk:text-sm">
            <!-- A small repeat mark beside the number, no word: the tab says Usual, and its first visit explains the number once. Its name is read aloud. -->
            <!-- A link while a tap would use it: the mark and the number dark, with one line under both (not the business's color, which means "in this order"); plain once used. -->
            <span class="inline-flex items-center gap-1 border-b-2 border-transparent pb-0.5 group-enabled:border-current group-enabled:font-semibold group-enabled:text-ink sm:hidden">
              <AppIcon name="repeat" :size="14" class="shrink-0" />
              <span>{{ format.quantity(usual) }}</span>
            </span>
            <span class="max-sm:hidden">{{ format.quantity(usual) }}</span>
          </span>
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
      <p v-if="checkout" class="olist-subtotal tabular text-right text-sm font-medium" :class="subtotal ? 'text-ink' : 'text-muted'">
        <template v-if="subtotal">{{ subtotal }}</template>
        <template v-else><span aria-hidden="true">{{ t('order.columns.noSubtotal') }}</span><span class="sr-only">{{ t('order.noPrice') }}</span></template>
      </p>
      <div v-if="checkout" class="olist-remove"><RemoveButton v-if="removable" class="-mr-1.5 ml-auto size-10" :name="name" @remove="emit('remove')" /></div>
    </div>
    <NumberPad
      v-if="editing && !heldNote && !typesIn"
      :value="Math.round(quantity / 1000)"
      @change="emit('change', $event * 1000)"
      class="mt-2 scroll-mt-16 scroll-mb-[var(--order-bar-room,9rem)] pointer-fine:hidden sm:ml-auto sm:max-w-80 desk:scroll-mb-6"
      @done="emit('close')"
      @cancel="emit('close')"
    />
  </li>
</template>
