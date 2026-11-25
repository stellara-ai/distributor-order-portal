<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import SettingsDialog from '@/shared/SettingsDialog.vue'
import AppIcon from '@/shared/AppIcon.vue'
import BusinessName from '@/shared/BusinessName.vue'
import CartLink from './CartLink.vue'
import LocationDialog from './LocationDialog.vue'
import LocationSwitch from './LocationSwitch.vue'
import { useOrder } from '../views/useOrder'

/**
 * The ordering screens' bar. On a phone it is one row: the back arrow when there is
 * one, the location, settings and orders; the screen's title is for screen readers
 * only. On a desk the way back sits on the title line as a path: "Your usual › Your orders".
 */
defineProps<{
  title: string
  /** For screens where the switch below already says where you are: the title is kept for screen readers only. */
  titleHidden?: boolean
  /** Where the back arrow goes. No arrow when absent. */
  back?: RouteLocationRaw
  /** Names the screen back returns to: the start of the path on a desk, read aloud on a phone. */
  backLabel?: string
  /** The screen has no order bar: an order being prepared shows as a cart. */
  showCart?: boolean
}>()

const { t } = useI18n()
const order = useOrder()
const dialog = ref<InstanceType<typeof LocationDialog>>()
const settings = ref<InstanceType<typeof SettingsDialog>>()

// While a sent order is being changed, the order in hand is that one, and the strip below speaks for it.
const cart = computed(() => {
  if (order.change.value || order.isEmpty.value) return undefined
  const products = order.summary.value.productCount
  const requests = order.orderedRequests.value.length
  const contents = [
    ...(products > 0 ? [t('order.summary.products', products)] : []),
    ...(requests > 0 ? [t('order.summary.requests', requests)] : []),
  ]
  return { count: products + requests, label: t('order.cart', { contents: contents.join(', ') }) }
})
</script>

<template>
  <header
    class="border-b border-transparent bg-bar hc:border-bar-edge px-2 pt-[env(safe-area-inset-top,0px)] text-on-bar desk:px-0"
    :class="titleHidden ? 'pb-1 desk:pt-1.5 desk:pb-1.5' : 'pb-1 desk:pt-1.5 desk:pb-3.5'"
  >
    <div class="mx-auto flex max-w-[88rem] items-center gap-1 desk:px-8">
      <BusinessName class="mr-1 shrink-0 border-r border-bar-edge py-2 pr-5 max-desk:hidden" :name="order.session.data.value?.brand?.name" />
      <!-- A desk shows the way back on the title line instead, when it has a name. -->
      <RouterLink
        v-if="back"
        :to="back"
        class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press"
        :class="backLabel ? 'desk:hidden' : ''"
        :aria-label="backLabel ?? t('order.back')"
      >
        <AppIcon name="chevron-left" />
      </RouterLink>
      <div class="flex min-w-0 flex-1">
        <LocationSwitch @open="dialog?.open()" />
      </div>
      <!-- First, so the other two never move when it comes and goes. -->
      <CartLink v-if="cart && showCart" :to="{ name: 'order-review' }" :count="cart.count" :label="cart.label" />
      <!-- On the narrowest screens the cart takes the place of settings, which every list still has, so the location can be read. -->
      <button
        type="button"
        class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press"
        :class="cart && showCart ? '@max-[18rem]/app:hidden' : ''"
        :aria-label="t('settings.title')"
        @click="settings?.open()"
      >
        <AppIcon name="settings" :size="22" />
      </button>
      <!-- On "Your orders" a short bar under the icon shows you are there, like a chosen tab; it is announced as the current page. -->
      <RouterLink
        v-slot="{ isExactActive }"
        :to="{ name: 'order-history' }"
        class="pressable relative flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg active:bg-bar-press @min-[23rem]/app:px-2 desk:-mr-2"
        :class="cart && showCart ? '@max-[30rem]/app:px-0' : ''"
        :aria-label="t('order.historyTitle')"
      >
        <AppIcon name="history" :size="22" />
        <!-- The word where there is room for it beside the location, and no cart. -->
        <span class="hidden text-sm font-semibold @min-[23rem]/app:inline" :class="cart && showCart ? '@max-[30rem]/app:hidden' : ''">{{ t('order.historyShort') }}</span>
        <span v-if="isExactActive" class="absolute inset-x-2.5 bottom-0.5 h-[3px] rounded-full bg-on-bar" aria-hidden="true" />
      </RouterLink>
    </div>
    <h1 v-if="titleHidden" class="sr-only">{{ title }}</h1>
    <!-- A phone's bar is one row: the title is read aloud there but not shown. -->
    <div v-else class="mx-auto mt-1 flex max-w-[88rem] items-center gap-1 px-2 text-[1.375rem] leading-tight font-bold max-desk:sr-only desk:px-8">
      <template v-if="back && backLabel">
        <RouterLink
          :to="back"
          class="rounded-sm opacity-70 underline-offset-4 hover:underline hover:opacity-100 max-desk:hidden"
        >
          {{ backLabel }}
        </RouterLink>
        <AppIcon name="chevron-right" :size="20" class="opacity-50 max-desk:hidden" />
      </template>
      <h1>{{ title }}</h1>
    </div>
    <SettingsDialog ref="settings" show-start-view />
    <LocationDialog
      ref="dialog"
      :locations="order.locations.value"
      :current-id="order.locationId.value"
      @choose="order.setLocation"
    />
  </header>
</template>
