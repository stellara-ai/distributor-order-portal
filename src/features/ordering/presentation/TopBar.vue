<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import BrandLogo from '@/app/BrandLogo.vue'
import SettingsDialog from '@/app/SettingsDialog.vue'
import AppIcon from '@/shared/AppIcon.vue'
import LocationDialog from './LocationDialog.vue'
import LocationSwitch from './LocationSwitch.vue'
import { useOrder } from './useOrder'

/**
 * The ordering screens' bar. On a phone it is one row: the back arrow when there is
 * one, the logo on the main screen only, the location, settings and orders; the
 * screen's title is for screen readers only. On a desk the logo
 * leads the bar on every screen, and the way back sits on the title line as a path:
 * "Your usual › Your orders".
 */
defineProps<{
  title: string
  /** For screens where the switch below already says where you are: the title is kept for screen readers only. */
  titleHidden?: boolean
  /** The main ordering screen (the usual list and the catalog): the only phone screen that shows the logo. */
  home?: boolean
  /** Where the back arrow goes. No arrow when absent. */
  back?: RouteLocationRaw
  /** Names the screen back returns to: the start of the path on a desk, read aloud on a phone. */
  backLabel?: string
}>()

const { t } = useI18n()
const order = useOrder()
const dialog = ref<InstanceType<typeof LocationDialog>>()
const settings = ref<InstanceType<typeof SettingsDialog>>()
</script>

<template>
  <header
    class="border-b border-bar-edge bg-bar px-2 pt-[env(safe-area-inset-top,0px)] text-on-bar lg:px-0"
    :class="titleHidden ? 'pb-1' : 'pb-1 lg:pb-3'"
  >
    <div class="mx-auto flex max-w-6xl items-center gap-1 lg:px-6">
      <!-- A desk shows the way back on the title line instead, when it has a name. -->
      <RouterLink
        v-if="back"
        :to="back"
        class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press"
        :class="backLabel ? 'lg:hidden' : ''"
        :aria-label="backLabel ?? t('order.back')"
      >
        <AppIcon name="chevron-left" />
      </RouterLink>
      <span class="contents" :class="home ? '' : 'max-lg:hidden'">
        <BrandLogo :logo="order.session.data.value?.brand?.logo" />
      </span>
      <div class="flex min-w-0 flex-1">
        <LocationSwitch @open="dialog?.open()" />
      </div>
      <button
        type="button"
        class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press"
        :aria-label="t('settings.title')"
        @click="settings?.open()"
      >
        <AppIcon name="settings" />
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
    <!-- A phone's bar is one row: the title is read aloud there but not shown. -->
    <div v-else class="mx-auto mt-1 flex max-w-6xl items-center gap-1 px-2 text-[1.375rem] leading-tight font-bold max-lg:sr-only lg:px-6">
      <template v-if="back && backLabel">
        <RouterLink
          :to="back"
          class="rounded-sm opacity-70 underline-offset-4 hover:underline hover:opacity-100 max-lg:hidden"
        >
          {{ backLabel }}
        </RouterLink>
        <AppIcon name="chevron-right" :size="20" class="opacity-50 max-lg:hidden" />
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
