<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { Thousandths } from '@core/money'

import AppIcon from '@/shared/AppIcon.vue'
import ProductPlaceholder from '@/shared/ProductPlaceholder.vue'
import NumberPad from '@/shared/NumberPad.vue'
import { typesIn } from '@/shared/pointer'
import { useDesk } from '@/shared/useDesk'
import QuantityControl from './QuantityControl.vue'
import { type ProductLineProps, useProductLine } from './productLine'

/**
 * One product as a picture card, for the Pictures view on a tablet or computer: the photo large, then the
 * name, the unit, the price with the usual quantity beside it, and the quantity's controls across the card.
 * A product without a photo, or whose photo fails, shows the placeholder drawing in its place, still under the mouse.
 * Typing a quantity opens the number pad over the card's photo on a touch screen; with a mouse and keyboard
 * the number is typed straight into its field (owner, 2026-12-12). On a desk the card is quieter: the photo inset at
 * 3:2, the name in medium weight with room for two lines, the price beside "Usual 14", and the list's quantity
 * pill across the card, so every card in a row lines up from photo to pill.
 */
const props = defineProps<ProductLineProps>()
const emit = defineEmits<{ change: [quantity: Thousandths]; edit: []; close: [] }>()

const { t } = useI18n()
const { name, unit, description, price, priced, photoFailed, usual, canUseUsual, useUsualLabel, useUsual, toggleEditing, format } = useProductLine(props, emit)
/** On a desk (owner, 2026-12-12): a quiet card, the photo inset at 3:2, growing a touch only under the mouse on the photo itself, the usual said in words. */
const desk = useDesk()
</script>

<template>
  <li
    class="ui-card relative flex min-w-0 flex-col overflow-hidden rounded-lg desk:rounded-[0.9375rem] desk:border desk:border-line desk:p-2.5 desk:shadow-[0_2px_6px_rgb(0_0_0/0.03)] desk:transition-[border-color,box-shadow] desk:duration-150 desk:ease-out desk:hover:border-line-strong desk:hover:shadow-[0_3px_10px_rgb(0_0_0/0.05)] motion-reduce:transition-none"
    :class="[editing && !desk ? 'ui-chosen-card' : '', desk ? '' : 'ui-zoom-host']"
  >
    <div class="aspect-[4/3] shrink-0 overflow-hidden bg-well desk:aspect-[3/2] desk:rounded-[0.6875rem]" :class="desk ? 'ui-zoom-soft' : ''">
      <img
        v-if="product.photo?.trim() && !photoFailed"
        :src="product.photo"
        alt=""
        loading="lazy"
        decoding="async"
        class="size-full object-cover"
        :class="desk ? '' : 'ui-zoom'"
        @error="photoFailed = true"
      />
      <ProductPlaceholder v-else />
    </div>
    <div class="flex flex-1 flex-col p-3 sm:p-4 desk:px-1 desk:pt-2.5 desk:pb-0">
      <p class="leading-snug font-semibold break-words desk:min-h-[2.75em] desk:text-[0.9375rem] desk:font-medium hc:font-semibold">{{ name }}</p>
      <p class="mt-0.5 text-sm leading-snug text-muted [overflow-wrap:anywhere] desk:text-[0.8125rem]">{{ unit }}</p>
      <p v-if="description" class="mt-1 line-clamp-2 text-sm leading-snug text-muted desk:hidden" :title="description">{{ description }}</p>
      <p v-if="heldNote" class="mt-1 text-sm leading-snug font-semibold text-waiting">{{ heldNote }}</p>
      <div class="mt-auto flex min-h-11 flex-wrap items-center justify-between gap-x-2 pt-1 desk:pt-2">
        <span class="tabular text-[0.9375rem] whitespace-nowrap desk:font-medium" :class="priced ? 'font-figure text-ink' : 'text-muted'">{{ price }}</span>
        <!-- The usual quantity, as on a phone's row: the repeat mark and the number; a tap makes it this order's. -->
        <button
          v-if="usual !== undefined"
          type="button"
          class="pressable -mr-1.5 flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-1.5 text-[0.9375rem] text-muted enabled:active:bg-brand-tint enabled:hover:bg-tap enabled:hover:text-ink disabled:text-faint"
          :aria-label="useUsualLabel"
          :title="t('order.columns.usual')"
          :disabled="!canUseUsual"
          @click="useUsual"
        >
          <AppIcon v-if="!desk" name="repeat" :size="14" class="shrink-0" />
          <span v-else class="text-xs">{{ t('order.columns.usualQty') }}</span>
          <span class="tabular border-b-2 border-transparent desk:text-[0.8125rem]" :class="canUseUsual ? 'border-current font-semibold text-ink desk:font-medium' : ''">{{ format.quantity(usual) }}</span>
        </button>
      </div>
      <QuantityControl class="mt-1" fill :quantity="quantity" :label="name" :editing="editing" :locked="locked || !!heldNote" @change="emit('change', $event)" @type="toggleEditing" />
    </div>
    <!-- Over the photo, so the cards beside it keep their size; the quantity stays in sight under it. -->
    <div v-if="editing && !heldNote && !typesIn" class="absolute inset-x-1.5 top-1.5 z-10 rounded-lg bg-ground p-1 shadow-lg pointer-fine:hidden">
      <NumberPad :value="Math.round(quantity / 1000)" @change="emit('change', $event * 1000)" @done="emit('close')" @cancel="emit('close')" />
    </div>
  </li>
</template>
