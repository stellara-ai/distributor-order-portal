<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import SideDrawer from '@/shared/SideDrawer.vue'

import { lineAmount, type Cents, type Thousandths } from '@core/money'

import AppIcon from '@/shared/AppIcon.vue'
import EmptyOrder from './EmptyOrder.vue'
import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import { displayCase } from '@/shared/productName'
import type { OfficeRequest } from '@/shared/orderTypes'
import type { FavoriteChoice, Product } from '../../model'
import RemoveButton from './RemoveButton.vue'
import RemovedNotice from './RemovedNotice.vue'
import FavoriteButton from './FavoriteButton.vue'
import WentOutBanner from './WentOutBanner.vue'

/** The current Chef order, opened from the touch order bar as a right-side drawer. */
defineProps<{
  empty: boolean
  favoritesOn?: boolean
  clearable: boolean
  lines: { product: Product; quantity: Thousandths }[]
  requests: OfficeRequest[]
  summary: { productCount: number; total: Cents; unpricedCount: number }
  /** What one tap may take out. */
  removable: string[]
  /** The line just taken out, while Undo can put it back. */
  removed?: string
  favorite?: FavoriteChoice
  /** The favorite it was filled from, by name: the order is titled with it. */
  fromFavorite?: string
  /** When that favorite last went out, said above the order (owner, 2026-12-12). */
  wentOut?: { tone: 'warning' | 'info'; text: string }
}>()
const emit = defineEmits<{ clear: []; favorite: []; remove: [id: string]; undo: [] }>()

const { t, locale } = useI18n()
const format = useFormat()
const titleId = useId()
const drawer = useTemplateRef('drawer')

function clear() {
  drawer.value?.close()
  emit('clear')
}
function saveFavorite() {
  drawer.value?.close()
  emit('favorite')
}

defineExpose({
  open: () => drawer.value?.open(),
  close: () => drawer.value?.close(),
})
</script>

<template>
  <SideDrawer ref="drawer" :title="fromFavorite ?? t('order.summary.title')">
    <div class="flex h-full min-h-0 flex-col">
      <header class="flex shrink-0 items-center justify-between gap-2 border-b border-line px-4 py-2">
        <h2 :id="titleId" class="flex min-w-0 flex-1 items-center gap-3 text-lg font-bold">
          <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ fromFavorite ?? t('order.summary.title') }}</span>
          <AppIcon v-if="fromFavorite" name="bookmark" :size="22" filled class="text-brand-text shrink-0" :title="t('favorites.heading')" />
        </h2>
        <button
          type="button"
          class="pressable -mr-2 flex size-11 items-center justify-center rounded-lg active:bg-well"
          :aria-label="t('order.close')"
          data-vaul-no-drag
          @click="drawer?.close()"
        >
          <AppIcon name="close" />
        </button>
      </header>
      <WentOutBanner v-if="wentOut && fromFavorite" class="mx-4 mt-3 shrink-0" :tone="wentOut.tone" :text="wentOut.text" />

      <div v-if="empty" class="flex flex-1 items-center justify-center"><EmptyOrder :favorites="favoritesOn" /></div>
      <ul v-else class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
        <li v-for="line in lines" :key="line.product.id" class="flex items-start gap-3 border-b border-line py-1.5 last:border-0">
          <span class="tabular w-10 shrink-0 text-right font-bold text-brand-text">{{ format.quantity(line.quantity) }}</span>
          <span class="min-w-0 flex-1 break-words">
            {{ displayCase(line.product.name[locale as AppLocale]) }}
            <!-- The unit tells look-alikes apart (a gallon and a half gallon of the same milk). -->
            <span class="block text-sm text-muted">{{ displayCase(line.product.unit[locale as AppLocale]) }}</span>
          </span>
          <span class="tabular shrink-0 text-right" :class="line.product.unitPrice === null ? 'text-muted' : ''">
            {{ line.product.unitPrice === null ? t('order.noPrice') : format.money(lineAmount(line.product.unitPrice, line.quantity)) }}
          </span>
          <RemoveButton v-if="removable.includes(line.product.id)" class="-mr-2" :name="displayCase(line.product.name[locale as AppLocale])" @remove="emit('remove', line.product.id)" />
        </li>
        <li v-for="request in requests" :key="request.id" class="flex items-start gap-3 border-b border-line py-1.5 last:border-0">
          <span class="tabular w-10 shrink-0 text-right font-bold text-brand-text">{{ format.quantity(request.quantity) }}</span>
          <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ request.text }}</span>
          <span class="shrink-0 text-muted">{{ t('order.request.short') }}</span>
          <RemoveButton v-if="removable.includes(request.id)" class="-mr-2" :name="request.text" @remove="emit('remove', request.id)" />
        </li>
      </ul>
      <RemovedNotice v-if="removed" class="shrink-0" :text="removed" @undo="emit('undo')" />

      <footer class="shrink-0 border-t border-line px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
        <div class="flex items-baseline justify-between gap-3">
          <span class="text-sm font-semibold text-muted">{{ t('order.summary.products', summary.productCount) }}</span>
          <span class="tabular text-2xl font-strong">{{ format.money(summary.total) }}</span>
        </div>
        <p v-if="summary.unpricedCount > 0" class="mt-1 text-xs text-muted">
          {{ t('order.summary.unpricedNote', summary.unpricedCount) }}
        </p>
        <FavoriteButton v-if="favorite" class="mt-3 w-full" raised :state="favorite" @save="saveFavorite" />
        <button
          v-if="clearable"
          type="button"
          class="raised pressable mt-3 min-h-12 w-full rounded-lg border border-key-edge bg-key px-4 font-semibold text-problem active:bg-problem-tint"
          @click="clear"
        >
          {{ t('order.clear.action') }}
        </button>
        <slot name="extra" />
      </footer>
    </div>
  </SideDrawer>
</template>
