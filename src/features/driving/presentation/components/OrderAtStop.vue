<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { type RouteLocationRaw, RouterLink } from 'vue-router'

import { changedSinceLoaded, isLoaded } from '@core/pickList'
import AppIcon from '@/shared/AppIcon.vue'
import ProductThumb from '@/shared/ProductThumb.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import type { DriveOrder } from '../../model'

/**
 * One order at a stop, on its own: who sent it, its lines with anything not on the truck marked,
 * and its own signature. Orders at one place stand apart, each with its invoice.
 */
const props = defineProps<{
  order: DriveOrder
  /** Where Sign now and Signed on paper go; absent where signing cannot happen here. */
  sign?: RouteLocationRaw
  paper?: RouteLocationRaw
  /** The person may invoice it here. */
  mayInvoice: boolean
  invoicing: boolean
  /** Each product's photo by its id; absent when the business shows no photos. */
  photos?: Record<string, string>
}>()
const emit = defineEmits<{ invoice: [] }>()

const { t, locale } = useI18n()
const format = useFormat()
const lang = computed(() => locale.value as AppLocale)
const lines = computed(() => props.order.lines.filter((line) => line.quantity > 0))
</script>

<template>
  <article class="overflow-hidden rounded-lg border border-line bg-chosen" :aria-labelledby="`order-${order.reference}`">
    <header class="border-b border-line px-4 py-3">
      <h3 :id="`order-${order.reference}`" class="text-lg font-bold">{{ t('drive.stop.order', { reference: order.reference }) }}</h3>
      <p class="text-muted [overflow-wrap:anywhere]">{{ t('drive.stop.from', { name: order.placedBy }) }}</p>
    </header>
    <ul class="divide-y divide-line">
      <li v-for="line in lines" :key="line.id" class="flex items-center gap-3 px-3 py-3">
        <span class="tabular min-w-10 shrink-0 text-right text-[1.75rem] leading-none font-bold">{{ format.quantity(line.quantity) }}</span>
        <ProductThumb v-if="photos" :src="line.productId ? photos[line.productId] : undefined" />
        <span class="min-w-0 flex-1">
          <span class="block text-lg leading-snug font-semibold [overflow-wrap:anywhere]">{{ line.name[lang] }}</span>
          <span class="block text-muted">{{ line.productId === undefined ? t('drive.load.special') : line.unit?.[lang] }}</span>
          <span
            v-if="!isLoaded(line)"
            class="mt-1 inline-flex items-center gap-1 rounded-md bg-waiting-tint px-2 py-0.5 text-sm font-semibold text-waiting"
          >
            <AppIcon name="alert" :size="16" />{{ changedSinceLoaded(line) ? t('drive.load.changed') : t('drive.stop.notLoaded') }}
          </span>
        </span>
      </li>
    </ul>
    <footer class="border-t border-line p-3">
      <!-- Signed already, before delivery: it is only marked delivered, under that signature. -->
      <RouterLink
        v-if="order.invoiced && order.signed && paper"
        :to="paper"
        class="raised pressable flex min-h-14 w-full items-center justify-center rounded-lg bg-brand text-lg font-bold text-on-brand active:bg-brand-press"
      >
        {{ t('signing.markDelivered') }}
      </RouterLink>
      <template v-else-if="order.invoiced && sign">
        <RouterLink :to="sign" class="raised pressable flex min-h-14 w-full items-center justify-center rounded-lg bg-brand text-lg font-bold text-on-brand active:bg-brand-press">
          {{ t('drive.stop.sign') }}
        </RouterLink>
        <RouterLink
          v-if="paper"
          :to="paper"
          class="pressable mt-1 flex min-h-12 w-full items-center justify-center rounded-lg font-semibold text-secondary-text underline underline-offset-4 active:bg-tap"
        >
          {{ t('drive.stop.paper') }}
        </RouterLink>
      </template>
      <AsyncButton
        v-else-if="order.status === 'sent' && mayInvoice && !order.needsPrice"
        class="raised pressable flex min-h-14 w-full items-center justify-center rounded-lg border border-key-edge bg-key text-lg font-semibold active:bg-tap disabled:opacity-60"
        :busy="invoicing"
        :label="t('drive.stop.invoice')"
        :busy-label="t('drive.stop.invoicing')"
        @click="emit('invoice')"
      />
      <p v-else-if="!order.invoiced" class="flex items-start gap-2 rounded-lg bg-waiting-tint px-3 py-2.5 font-semibold text-waiting" role="status">
        <AppIcon name="clock" :size="22" />{{ order.status !== 'sent' ? t('drive.stop.invoiceComing') : order.needsPrice ? t('drive.stop.needsPrice') : t('drive.stop.noInvoice') }}
      </p>
    </footer>
  </article>
</template>
