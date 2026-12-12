<script setup lang="ts">
import { lineAmount, type Thousandths } from '@core/money'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import MoreMenu from '@/shared/MoreMenu.vue'
import ProductThumb from '@/shared/ProductThumb.vue'
import EmptyOrder from './EmptyOrder.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import NumberPad from '@/shared/NumberPad.vue'
import FavoriteButton from './FavoriteButton.vue'
import RemoveButton from './RemoveButton.vue'
import WentOutBanner from './WentOutBanner.vue'
import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import { displayCase } from '@/shared/productName'
import type { OrderInHand } from '../../model'

/**
 * On a desktop, the order beside the list, in place of the bottom bar, with what became
 * of the last send above it. It is the order's one place on a desktop (owner, 2026-12-10): a line's
 * quantity is clicked and typed here, Enter to keep it; typed down to 0 and kept, the line leaves,
 * as the bin does, with its Undo. With a mouse the number is typed straight in; on a touch screen
 * the pad opens under the line. A line stays at its last number while the typing reads 0, so it
 * never vanishes under the keys.
 */
const props = defineProps<{
  order: OrderInHand
  location?: string
  actionLabel: string
  disabled?: boolean
  busy?: boolean
  hint?: string
  detail?: string
}>()
const emit = defineEmits<{
  action: []
  clear: []
  favorite: []
  remove: [id: string]
  quantity: [productId: string, quantity: Thousandths]
  requestQuantity: [requestId: string, quantity: Thousandths]
}>()

const { t, locale } = useI18n()
/** The panel is a desk's, with room to say Review order (owner, 2026-12-12); the phone's bar keeps Review. */
const label = computed(() => (props.actionLabel === t('order.review') ? t('order.reviewOrder') : props.actionLabel))
const format = useFormat()

/** The line being typed, and the number typed so far, in whole units. */
const typing = ref<{ id: string; request: boolean; value: number }>()

function toggle(id: string, request: boolean, quantity: Thousandths) {
  typing.value = typing.value?.id === id ? undefined : { id, request, value: Math.round(quantity / 1000) }
}

function typed(value: number) {
  const line = typing.value
  if (!line) return
  line.value = value
  if (value === 0) return
  if (line.request) emit('requestQuantity', line.id, value * 1000)
  else emit('quantity', line.id, value * 1000)
}

function keep() {
  const line = typing.value
  typing.value = undefined
  if (line?.value === 0) emit('remove', line.id)
}

const quantityClass = 'pressable tabular -my-1 w-12 shrink-0 rounded-lg py-1 text-right font-medium hc:font-bold text-brand-text pr-2'
</script>

<template>
  <section class="ui-card flex flex-col overflow-hidden rounded-lg" :aria-label="t('order.summary.title')">
    <slot name="notice" />
    <!-- Its name (the saved order's, or Your order), where it goes, and how it goes; Clear order under ⋯ (owner, 2026-12-12). -->
    <div class="shrink-0 border-b border-line px-5 py-4">
      <div class="flex items-start gap-2">
        <h2 class="min-w-0 flex-1 text-[1.375rem] leading-tight font-strong tracking-[-0.015em] [overflow-wrap:anywhere]">
          {{ order.fromFavorite && !order.changing ? order.fromFavorite : order.changing ? t('order.change.bar', { reference: order.changing }) : t('order.summary.title') }}
        </h2>
        <MoreMenu class="-mt-1 -mr-2" :label="t('favorites.desk.more')" :items="order.clearable ? [{ id: 'clear', label: t('order.clear.action'), icon: 'trash', danger: true }] : []" @choose="emit('clear')" />
      </div>
      <p class="mt-0.5 text-sm text-muted">{{ location }}</p>
      <span v-if="order.fromSchedule && !order.changing" :data-mark="order.fromSchedule.kind" class="ui-photo-mark mt-2 inline-flex h-6 items-center gap-1 rounded-full pr-2.5 pl-2 text-xs font-medium">
        <AppIcon :name="order.fromSchedule.kind === 'auto' ? 'bolt' : 'calendar-days'" :size="13" />
        {{ order.fromSchedule.kind === 'auto' ? t('favorites.card.auto') : t('favorites.card.scheduled') }}
      </span>
      <WentOutBanner v-if="order.wentOut && order.fromFavorite && !order.changing" class="mt-3" :tone="order.wentOut.tone" :text="order.wentOut.text" />
      <!-- When it next goes and how often, from its schedule. -->
      <dl v-if="order.fromSchedule && !order.changing" class="mt-3 space-y-2 text-sm">
        <div v-if="order.fromSchedule.next" class="flex items-start gap-3">
          <AppIcon name="calendar-days" :size="18" class="mt-0.5 shrink-0 text-muted" />
          <div>
            <dt class="text-[0.8125rem] text-muted">{{ t('favorites.desk.next') }}</dt>
            <dd class="font-medium tabular">{{ order.fromSchedule.next }}</dd>
          </div>
        </div>
        <div class="flex items-center gap-3">
          <AppIcon name="repeat" :size="18" class="shrink-0 text-muted" />
          <dd>{{ order.fromSchedule.repeat }}</dd>
        </div>
      </dl>
    </div>
    <div v-if="!order.ready" class="h-24 px-4 py-6" aria-hidden="true">
      <span class="block h-4 w-40 animate-pulse rounded-lg bg-well motion-reduce:animate-none" />
    </div>
    <EmptyOrder v-else-if="order.empty" :favorites="order.favoritesOn" />
    <ul v-else class="min-h-24 flex-initial overflow-y-auto overscroll-contain py-3 pr-[calc(1.25rem-var(--scroll-lane))] pl-5 [scrollbar-gutter:stable]">
      <li v-for="line in order.lines" :key="line.product.id" class="flex flex-wrap items-start gap-x-3 border-b border-line py-2.5 text-sm last:border-b-0">
        <button
          v-if="order.removable.includes(line.product.id)"
          type="button"
          :class="[quantityClass, typing?.id === line.product.id ? 'bg-chosen ring-2 ring-brand-text' : 'active:bg-well hover:bg-well']"
          :aria-label="t('order.typeQuantity', { product: displayCase(line.product.name[locale as AppLocale]), quantity: format.quantity(line.quantity) })"
          :aria-expanded="typing?.id === line.product.id"
          @click="toggle(line.product.id, false, line.quantity)"
        >
          {{ format.quantity(typing?.id === line.product.id && typing.value === 0 ? 0 : line.quantity) }}
        </button>
        <span v-else class="tabular w-12 shrink-0 pr-2 text-right font-bold text-brand-text">{{ format.quantity(line.quantity) }}</span>
        <ProductThumb v-if="order.showPhotos" :src="line.product.photo ?? undefined" size="xl" />
        <span class="min-w-0 flex-1 break-words font-medium hc:font-semibold">
            {{ displayCase(line.product.name[locale as AppLocale]) }}
            <!-- The unit tells look-alikes apart (a gallon and a half gallon of the same milk); the amount at its end leaves the name the width. -->
            <span class="mt-0.5 flex items-baseline justify-between gap-2 font-normal">
              <span class="min-w-0 text-xs text-muted">{{ displayCase(line.product.unit[locale as AppLocale]) }}</span>
              <span class="tabular shrink-0 text-sm text-ink" :class="line.product.unitPrice === null ? 'text-muted' : ''">
                {{ line.product.unitPrice === null ? t('order.noPrice') : format.money(lineAmount(line.product.unitPrice, line.quantity)) }}
              </span>
            </span>
          </span>
        <RemoveButton v-if="order.removable.includes(line.product.id)" class="-mr-3" :name="displayCase(line.product.name[locale as AppLocale])" @remove="emit('remove', line.product.id)" />
        <NumberPad v-if="typing?.id === line.product.id" class="mt-2 basis-full pointer-fine:hidden" :value="typing.value" @change="typed" @done="keep" @cancel="typing = undefined" />
      </li>
      <li v-for="request in order.requests" :key="request.id" class="flex flex-wrap items-center gap-x-3 text-sm">
        <button
          v-if="order.removable.includes(request.id)"
          type="button"
          :class="[quantityClass, typing?.id === request.id ? 'bg-chosen ring-2 ring-brand-text' : 'active:bg-well hover:bg-well']"
          :aria-label="t('order.typeQuantity', { product: request.text, quantity: format.quantity(request.quantity) })"
          :aria-expanded="typing?.id === request.id"
          @click="toggle(request.id, true, request.quantity)"
        >
          {{ format.quantity(typing?.id === request.id && typing.value === 0 ? 0 : request.quantity) }}
        </button>
        <span v-else class="tabular w-12 shrink-0 pr-2 text-right font-bold text-brand-text">{{ format.quantity(request.quantity) }}</span>
        <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ request.text }}</span>
        <span class="shrink-0 text-muted">{{ t('order.request.short') }}</span>
        <RemoveButton v-if="order.removable.includes(request.id)" class="-mr-3" :name="request.text" @remove="emit('remove', request.id)" />
        <NumberPad v-if="typing?.id === request.id" class="mt-2 basis-full pointer-fine:hidden" :value="typing.value" @change="typed" @done="keep" @cancel="typing = undefined" />
      </li>
    </ul>
    <div class="shrink-0 border-t border-line px-5 pt-4 pb-5" aria-live="polite">
      <div class="flex items-baseline justify-between">
        <span class="text-sm text-muted">{{ t('order.summary.products', order.summary.productCount) }}</span>
        <span class="tabular text-2xl font-strong">{{ format.money(order.summary.total) }}</span>
      </div>
      <p v-if="order.summary.unpricedCount > 0" class="mt-1 text-xs text-muted">
        {{ t('order.summary.unpricedNote', order.summary.unpricedCount) }}
      </p>
      <p v-if="hint" class="mt-2 text-sm font-semibold text-problem">{{ hint }}</p>
      <AsyncButton
        class="raised pressable mt-4 flex min-h-12 w-full flex-col items-center justify-center rounded-lg py-1.5 bg-brand px-6 text-[0.9375rem] font-medium hc:font-semibold text-on-brand active:bg-brand-press disabled:bg-well disabled:text-faint"
        :busy="busy"
        :disabled="disabled || !order.ready"
        :busy-label="label"
        @click="emit('action')"
      >
        <span class="flex max-w-full flex-col items-center">
          <span>{{ label }}</span>
          <span v-if="detail" class="block max-w-full text-sm leading-tight font-semibold text-balance [overflow-wrap:anywhere]">{{ detail }}</span>
        </span>
      </AsyncButton>
      <FavoriteButton v-if="order.favorite" class="mt-2 w-full" :state="order.favorite" @save="emit('favorite')" />
      <!-- The reminder to order (owner, 2026-12-12), with the order rather than in the top bar beside the bell. -->
      <slot name="extra" />
    </div>
  </section>
</template>
