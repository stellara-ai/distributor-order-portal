<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import BannerAction from './BannerAction.vue'
import { closeCustomerView, customerView } from './customerView'
import TopBanner from './TopBanner.vue'

/**
 * While someone in the office sees a location as its people do: which one, that it is view only, and
 * Exit back to where it was opened. A notice about the whole app, pinned under the top bar.
 */
const { t } = useI18n()
const view = customerView()
</script>

<template>
  <TopBanner v-if="view" icon="store" place="app" :label="t('customerView.viewOnly')">
    <!-- One line (owner, 2026-12-12): "View only" is the strip under it and the banner's spoken name. -->
    <p class="truncate">{{ t('customerView.banner', { location: view.locationName, client: view.clientName }) }}</p>
    <template #actions>
      <BannerAction kind="no" :label="t('customerView.exit')" @press="closeCustomerView" />
    </template>
  </TopBanner>
</template>
