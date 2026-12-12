<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import { useDesk } from '@/shared/useDesk'
import { rowGrid } from './rowGrid'

/** Review on a desk (owner, 2026-12-12): unit price, quantity, each line's subtotal and its bin, the unit under the name. */
defineProps<{ checkout?: boolean }>()
const { t } = useI18n()
const desk = useDesk()
</script>

<template>
  <div
    :class="[rowGrid, checkout ? 'olist-checkout' : '']"
    class="sticky top-(--top-bar-height) z-10 border-b border-line-strong bg-ground px-4 py-2 quiet-label max-sm:hidden! desk:px-3 desk:font-medium"
  >
    <!-- From a tablet up: on a phone each row says what its parts are, so there is no heading. -->
    <span>{{ t('order.columns.product') }}</span>
    <span class="olist-unit-column">{{ t('order.columns.unit') }}</span>
    <span class="hidden text-right sm:block">{{ checkout && desk ? t('order.columns.unitPrice') : t('order.columns.price') }}</span>
    <span class="olist-usual-heading text-right desk:text-center">
      <span class="desk:hidden">{{ t('order.columns.usual') }}</span>
      <!-- On a desk, what the number is, said as the usual is worked out (core/usual.ts): the most often ordered, over the last 10 order days. -->
      <span class="hidden items-center justify-center gap-1 whitespace-nowrap desk:inline-flex" :title="t('order.columns.usualTip')">
        {{ t('order.columns.usualQty') }}
        <AppIcon name="info" :size="14" class="text-muted" />
        <span class="sr-only">{{ t('order.columns.usualTip') }}</span>
      </span>
    </span>
    <span class="text-center">{{ checkout && desk ? t('order.columns.quantityFull') : t('order.columns.quantity') }}</span>
    <span v-if="checkout" class="olist-subtotal text-right">{{ t('order.columns.subtotal') }}</span>
    <span v-if="checkout" class="olist-remove" aria-hidden="true" />
  </div>
</template>
