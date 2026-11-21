<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import BrandLogo from '@/app/BrandLogo.vue'
import SettingsDialog from '@/app/SettingsDialog.vue'
import AppIcon from '@/shared/AppIcon.vue'
import LocationDialog from './LocationDialog.vue'
import LocationSwitch from './LocationSwitch.vue'
import { useOrder } from './useOrder'

defineProps<{
  title: string
  /** For screens where the switch below already says where you are: the title is kept for screen readers only. */
  titleHidden?: boolean
  /** Where the back arrow goes. No arrow when absent. */
  back?: RouteLocationRaw
  /** Names the screen the back button returns to: shown on a desk, read aloud on a phone, where only the arrow shows. */
  backLabel?: string
}>()

const { t } = useI18n()
const order = useOrder()
const dialog = ref<InstanceType<typeof LocationDialog>>()
const settings = ref<InstanceType<typeof SettingsDialog>>()
const menu = ref<HTMLElement>()
const menuButton = ref<HTMLButtonElement>()

const canSwitch = computed(() => order.locations.value.length > 1)

// The menu opens under its button, against the right edge, wherever the bar sits.
function placeMenu(event: Event) {
  if ((event as ToggleEvent).newState !== 'open' || !menu.value || !menuButton.value) return
  const button = menuButton.value.getBoundingClientRect()
  menu.value.style.top = `${button.bottom + 4}px`
  menu.value.style.right = `${Math.max(8, window.innerWidth - button.right)}px`
}

function choose(open: () => void) {
  menu.value?.hidePopover()
  open()
}
</script>

<template>
  <header
    class="border-b border-bar-edge bg-bar px-2 pt-[env(safe-area-inset-top,0px)] text-on-bar lg:px-0"
    :class="titleHidden ? 'pb-1' : 'pb-3'"
  >
    <div class="mx-auto flex max-w-6xl items-center gap-1 lg:px-6">
      <RouterLink
        v-if="back"
        :to="back"
        class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg font-semibold active:bg-bar-press lg:w-auto lg:gap-0.5 lg:pr-3 lg:pl-1"
        :aria-label="backLabel ? undefined : t('order.back')"
      >
        <AppIcon name="chevron-left" />
        <span v-if="backLabel" class="max-lg:sr-only">{{ backLabel }}</span>
      </RouterLink>
      <!-- Past the first screens, a phone gives the logo's room to the location's name. -->
      <span class="contents" :class="back ? 'max-lg:hidden' : ''">
        <BrandLogo :logo="order.session.data.value?.brand?.logo" />
      </span>

      <!-- A phone shows the location as plain text and changes it from the menu; a desk keeps the button. -->
      <div class="flex min-w-0 flex-1">
        <LocationSwitch class="max-lg:hidden" @open="dialog?.open()" />
        <p class="flex min-h-11 min-w-0 items-center px-2 text-sm font-semibold lg:hidden">
          <span class="truncate">{{ order.location.value?.name }}</span>
        </p>
      </div>

      <button
        type="button"
        class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press max-lg:hidden"
        :aria-label="t('settings.title')"
        @click="settings?.open()"
      >
        <AppIcon name="settings" />
      </button>
      <button
        ref="menuButton"
        type="button"
        popovertarget="top-bar-menu"
        class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press lg:hidden"
        :aria-label="t('order.menu.label')"
      >
        <AppIcon name="more" />
      </button>

      <!-- On "Your orders" a short bar under the icon shows you are there, like a chosen tab; it is announced as the current page. -->
      <RouterLink
        v-slot="{ isExactActive }"
        :to="{ name: 'order-history' }"
        class="pressable relative flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press lg:-mr-2.5"
        :aria-label="t('order.historyTitle')"
      >
        <AppIcon name="history" />
        <span v-if="isExactActive" class="absolute inset-x-2.5 bottom-0.5 h-[3px] rounded-full bg-on-bar" aria-hidden="true" />
      </RouterLink>
    </div>
    <h1 v-if="titleHidden" class="sr-only">{{ title }}</h1>
    <h1 v-else class="mx-auto mt-1 max-w-6xl px-2 text-[1.375rem] leading-tight font-bold lg:px-6">{{ title }}</h1>

    <div
      id="top-bar-menu"
      ref="menu"
      popover
      class="fixed inset-auto m-0 min-w-56 rounded-xl border border-line-strong bg-ground p-1.5 text-ink shadow-lg"
      @toggle="placeMenu"
    >
      <button
        v-if="canSwitch"
        type="button"
        class="pressable flex min-h-12 w-full items-center rounded-lg px-3 text-left font-semibold active:bg-well"
        @click="choose(() => dialog?.open())"
      >
        {{ t('order.menu.changeLocation') }}
      </button>
      <button
        type="button"
        class="pressable flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left font-semibold active:bg-well"
        @click="choose(() => settings?.open())"
      >
        {{ t('settings.title') }}
      </button>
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
