<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import { usePreferencesStore } from '@/app/preferences'
import AppIcon from '@/shared/AppIcon.vue'
import LocationDialog from './LocationDialog.vue'
import { useOrder } from './useOrder'

defineProps<{
  title: string
  /** Shown beside the title, such as the delivery day. */
  detail?: string
  /** Where the back arrow goes. No arrow when absent. */
  back?: RouteLocationRaw
}>()

const { t } = useI18n()
const preferences = usePreferencesStore()
const order = useOrder()
const dialog = ref<InstanceType<typeof LocationDialog>>()

const canSwitch = computed(() => order.locations.value.length > 1)
const otherLanguage = computed(() => (preferences.locale === 'en' ? 'es' : 'en'))

function switchLanguage() {
  preferences.locale = otherLanguage.value
}
</script>

<template>
  <header class="bg-brand px-2 pt-[env(safe-area-inset-top,0px)] pb-3 text-on-brand lg:px-6">
    <div class="mx-auto flex max-w-6xl items-center gap-1">
      <RouterLink
        v-if="back"
        :to="back"
        class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-brand-press"
        :aria-label="t('order.back')"
      >
        <AppIcon name="chevron-left" />
      </RouterLink>
      <button
        v-if="canSwitch"
        type="button"
        class="pressable flex min-h-11 min-w-0 flex-1 items-center gap-1 rounded-lg px-2 text-left active:bg-brand-press"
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
        class="pressable flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm font-semibold active:bg-brand-press"
        :lang="otherLanguage"
        @click="switchLanguage"
      >
        {{ t('order.otherLanguage') }}
      </button>
      <RouterLink
        :to="{ name: 'order-history' }"
        class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-brand-press"
        :aria-label="t('order.historyTitle')"
      >
        <AppIcon name="history" />
      </RouterLink>
    </div>
    <div class="mx-auto mt-1 flex max-w-6xl flex-wrap items-baseline justify-between gap-x-3 px-2">
      <h1 class="text-[22px] leading-tight font-bold">{{ title }}</h1>
      <p v-if="detail" class="text-[15px] font-semibold">{{ detail }}</p>
    </div>
    <LocationDialog
      ref="dialog"
      :locations="order.locations.value"
      :current-id="order.locationId.value"
      @choose="order.setLocation"
    />
  </header>
</template>
