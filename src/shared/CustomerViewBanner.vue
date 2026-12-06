<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from './AppIcon.vue'
import { closeCustomerView, customerView } from './customerView'

/**
 * While someone in the office sees a location as its people do: which one, that it is view only, and
 * Exit back to where it was opened. Pinned under the top bar, so it never scrolls out of sight.
 */
const { t } = useI18n()
const view = customerView()
</script>

<template>
  <div v-if="view" class="sticky top-(--top-bar-height,0px) z-10 flex items-center gap-3 bg-brand px-4 py-2 text-on-brand" role="status">
    <AppIcon name="store" :size="20" class="shrink-0" />
    <p class="min-w-0 flex-1 text-sm leading-snug">
      <span class="block truncate font-semibold">{{ t('customerView.banner', { location: view.locationName, client: view.clientName }) }}</span>
      <span class="block opacity-85">{{ t('customerView.viewOnly') }}</span>
    </p>
    <button type="button" class="pressable min-h-11 shrink-0 rounded-full bg-on-brand/15 px-4 font-semibold active:bg-on-brand/25" @click="closeCustomerView">{{ t('customerView.exit') }}</button>
  </div>
</template>
