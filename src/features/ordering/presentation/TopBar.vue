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

defineProps<{
  title: string
  /** For screens where the switch below already says where you are: the title is kept for screen readers only. */
  titleHidden?: boolean
  /** Where the back arrow goes. No arrow when absent. */
  back?: RouteLocationRaw
  /** Names the screen the back button returns to. On a phone it takes the logo's place. */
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
    :class="titleHidden ? 'pb-1' : 'pb-3'"
  >
    <div class="mx-auto flex max-w-6xl items-center gap-1 lg:px-6">
      <RouterLink
        v-if="back && backLabel"
        :to="back"
        class="pressable flex min-h-11 shrink-0 items-center gap-0.5 rounded-lg pr-3 pl-1 font-semibold active:bg-bar-press"
      >
        <AppIcon name="chevron-left" class="shrink-0" />
        <span class="truncate">{{ backLabel }}</span>
      </RouterLink>
      <RouterLink
        v-else-if="back"
        :to="back"
        class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press"
        :aria-label="t('order.back')"
      >
        <AppIcon name="chevron-left" />
      </RouterLink>
      <span class="contents" :class="backLabel ? 'max-lg:hidden' : ''">
        <BrandLogo :logo="order.session.data.value?.brand?.logo" />
      </span>
      <!-- With a labeled back button, a phone has no room for the location here: it moves to the title line. -->
      <div class="flex min-w-0 flex-1">
        <LocationSwitch :class="backLabel ? 'max-lg:hidden' : ''" @open="dialog?.open()" />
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
    <div v-else class="mx-auto mt-1 flex max-w-6xl items-center gap-x-1 px-2 lg:px-6">
      <h1 class="shrink-0 text-[1.375rem] leading-tight font-bold">{{ title }}</h1>
      <LocationSwitch v-if="backLabel" class="lg:hidden" @open="dialog?.open()" />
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
