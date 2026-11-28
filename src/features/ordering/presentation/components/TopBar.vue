<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import AppIcon from '@/shared/AppIcon.vue'
import type { BarMark } from '@/shared/brand'
import BusinessName from '@/shared/BusinessName.vue'
import type { Person } from '@/shared/person'
import { useNotificationBell } from '@/shared/notificationBell'
import ProfileMenu from '@/shared/ProfileMenu.vue'
import CartLink from './CartLink.vue'
import LocationDialog from './LocationDialog.vue'
import LocationSwitch from './LocationSwitch.vue'
import type { Location } from '../../model'

/**
 * The ordering screens' bar. On a phone it is one row: the back arrow when there is
 * one, the location, orders and the person signed in; the screen's title is for screen readers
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
  /** The business's name, where the bar has room for it. */
  businessName?: string
  /** The business's images, in place of its name. */
  businessMark?: BarMark
  person?: Person
  locations: Location[]
  location?: Location
  /** The screen shows one order, which is this location's: there is no other to choose. */
  oneOrder?: boolean
  /** An order being prepared, on a screen with no order bar: what it holds, in words for a screen reader. */
  cart?: { count: number; label: string }
}>()
const emit = defineEmits<{ chooseLocation: [id: string] }>()

const { t } = useI18n()
const bell = useNotificationBell()
const dialog = ref<InstanceType<typeof LocationDialog>>()
</script>

<template>
  <header
    class="bg-bar hc:border-b hc:border-bar-edge px-2 pt-[env(safe-area-inset-top,0px)] text-on-bar desk:px-0"
    :class="titleHidden ? 'pb-1 desk:pt-1.5 desk:pb-1.5' : 'pb-1 desk:pt-1.5 desk:pb-3.5'"
  >
    <div class="mx-auto flex max-w-[88rem] items-center gap-1 desk:px-8">
      <BusinessName class="mr-1 shrink-0 border-r border-bar-edge py-2 pr-5 max-desk:hidden" :name="businessName" :mark="businessMark" />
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
        <LocationSwitch :name="location?.name ?? ''" :can-switch="locations.length > 1 && !oneOrder" @open="dialog?.open()" />
      </div>
      <!-- First, so the others never move when it comes and goes. -->
      <CartLink v-if="cart" :to="{ name: 'order-review' }" :count="cart.count" :label="cart.label" />
      <!-- On "Your orders" a short bar under the icon shows you are there, like a chosen tab; it is announced as the current page. -->
      <RouterLink
        v-slot="{ isExactActive }"
        :to="{ name: 'order-history' }"
        class="pressable relative flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg active:bg-bar-press @min-[23rem]/app:px-2"
        :class="cart ? '@max-[30rem]/app:px-0' : ''"
        :aria-label="t('order.historyTitle')"
      >
        <AppIcon name="history" :size="22" />
        <!-- The word where there is room for it beside the location, and no cart. -->
        <span class="hidden text-sm font-semibold @min-[23rem]/app:inline" :class="cart ? '@max-[30rem]/app:hidden' : ''">{{ t('order.historyShort') }}</span>
        <span v-if="isExactActive" class="absolute inset-x-2.5 bottom-0.5 h-[3px] rounded-lg bg-on-bar" aria-hidden="true" />
      </RouterLink>
      <!-- On the narrowest screens the cart takes its place, so the location can be read; every list still has it. -->
      <component :is="bell" v-if="bell" />
      <ProfileMenu :class="cart ? '@max-[18rem]/app:hidden' : ''" :person="person" :business="businessName ? { name: businessName, icon: businessMark?.icon } : undefined" show-start-view />
    </div>
    <h1 v-if="titleHidden" class="sr-only">{{ title }}</h1>
    <!-- A phone's bar is one row: the title is read aloud there but not shown. -->
    <div v-else class="mx-auto mt-1 flex max-w-[88rem] items-center gap-1 px-2 text-[1.375rem] leading-tight font-bold max-desk:sr-only desk:px-8">
      <template v-if="back && backLabel">
        <RouterLink
          :to="back"
          class="rounded-lg opacity-70 underline-offset-4 hover:underline hover:opacity-100 max-desk:hidden"
        >
          {{ backLabel }}
        </RouterLink>
        <AppIcon name="chevron-right" :size="20" class="opacity-50 max-desk:hidden" />
      </template>
      <h1>{{ title }}</h1>
    </div>
    <LocationDialog
      ref="dialog"
      :locations="locations"
      :current-id="location?.id"
      @choose="emit('chooseLocation', $event)"
    />
  </header>
</template>
