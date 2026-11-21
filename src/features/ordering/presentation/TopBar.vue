<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import { usePreferencesStore } from '@/app/preferences'
import AppIcon from '@/shared/AppIcon.vue'
import LocationDialog from './LocationDialog.vue'
import SettingsDialog from './SettingsDialog.vue'
import { useOrder } from './useOrder'

defineProps<{
  title: string
  /** For screens where the switch below already says where you are: the title is kept for screen readers only. */
  titleHidden?: boolean
  /** Where the back arrow goes. No arrow when absent. */
  back?: RouteLocationRaw
}>()

const { t } = useI18n()
const order = useOrder()
const dialog = ref<InstanceType<typeof LocationDialog>>()
const settings = ref<InstanceType<typeof SettingsDialog>>()

const canSwitch = computed(() => order.locations.value.length > 1)

// A missing or broken logo leaves the bar as it is, never a broken-image icon.
const logoFailed = ref(false)
const preferences = usePreferencesStore()
const brandLogo = computed(() => order.session.data.value?.brand?.logo)
// Dark appearance uses the business's logo for dark backgrounds, when it has one.
const logo = computed(() => {
  const source = brandLogo.value
  if (logoFailed.value || !source) return undefined
  const dark = preferences.theme === 'dark'
  return {
    symbol: (dark && source.symbolDark) || source.symbol,
    wordmark: (dark && source.wordmarkDark) || source.wordmark,
  }
})
</script>

<template>
  <header
    class="border-b border-bar-press bg-bar px-2 pt-[env(safe-area-inset-top,0px)] text-on-bar lg:px-0"
    :class="titleHidden ? 'pb-1' : 'pb-3'"
  >
    <div class="mx-auto flex max-w-6xl items-center gap-1 lg:px-6">
      <RouterLink
        v-if="back"
        :to="back"
        class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press"
        :aria-label="t('order.back')"
      >
        <AppIcon name="chevron-left" />
      </RouterLink>
      <template v-if="logo">
        <img
          :src="logo.symbol"
          alt=""
          width="36"
          height="36"
          class="ml-1 size-9 shrink-0 object-contain md:hidden"
          @error="logoFailed = true"
        />
        <img
          :src="logo.wordmark"
          alt=""
          width="132"
          height="45"
          class="ml-1 hidden h-10 w-auto shrink-0 object-contain md:block lg:ml-0"
          @error="logoFailed = true"
        />
      </template>
      <button
        v-if="canSwitch"
        type="button"
        class="pressable flex min-h-11 min-w-0 flex-1 items-center gap-1 rounded-lg px-2 text-left active:bg-bar-press"
        :aria-label="t('order.location.switch', { location: order.location.value?.name ?? '' })"
        @click="dialog?.open()"
      >
        <span class="truncate text-sm font-semibold">{{ order.location.value?.name }}</span>
        <AppIcon name="chevron-down" :size="18" />
      </button>
      <p v-else class="flex min-h-11 min-w-0 flex-1 items-center truncate px-2 text-sm font-semibold">
        {{ order.location.value?.name }}
      </p>
      <button
        type="button"
        class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press"
        :aria-label="t('order.settings.title')"
        @click="settings?.open()"
      >
        <AppIcon name="settings" />
      </button>
      <RouterLink
        :to="{ name: 'order-history' }"
        class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press lg:-mr-2.5"
        :aria-label="t('order.historyTitle')"
      >
        <AppIcon name="history" />
      </RouterLink>
    </div>
    <h1 v-if="titleHidden" class="sr-only">{{ title }}</h1>
    <h1 v-else class="mx-auto mt-1 max-w-6xl px-2 text-[1.375rem] leading-tight font-bold lg:px-6">{{ title }}</h1>
    <SettingsDialog ref="settings" />
    <LocationDialog
      ref="dialog"
      :locations="order.locations.value"
      :current-id="order.locationId.value"
      @choose="order.setLocation"
    />
  </header>
</template>
