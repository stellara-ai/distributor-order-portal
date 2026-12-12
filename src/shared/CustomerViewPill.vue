<script setup lang="ts">
import { useI18n } from "vue-i18n";

import AppIcon from "./AppIcon.vue";
import BannerAction from "./BannerAction.vue";
import { closeCustomerView, customerView } from "./customerView";

/**
 * While someone in the office sees a location as its people do: a floating pill (owner, 2026-12-12)
 * instead of a banner, so it takes no room from the screen. On a wide screen it sits in the top bar's
 * empty middle; narrower, it hangs just under the bar. Which location, view only, and Exit back to
 * where it was opened. Amber, the banners' warning tone, so the office does not forget it is there.
 * Placed right after the top bar: a sticky line of no height that the pill hangs from.
 */
const { t } = useI18n();
const view = customerView();
</script>

<template>
  <div v-if="view" class="pointer-events-none sticky top-(--top-bar-height,0px) z-30 h-0">
    <section
      class="ui-banner-in pointer-events-auto absolute top-2 left-1/2 flex w-max max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-waiting/30 bg-waiting-tint py-1 pr-1 pl-1 text-sm text-ink shadow-float wide:top-[calc(0.5rem-var(--top-bar-height,0px))] wide:max-w-[34rem]"
      role="status"
      :aria-label="t('customerView.viewOnly')"
    >
      <span
        class="grid size-8 shrink-0 place-items-center rounded-full bg-waiting text-ground"
        aria-hidden="true"
        ><AppIcon name="eye" :size="16"
      /></span>
      <p class="min-w-0 truncate">
        {{ t("customerView.banner", { location: view.locationName, client: view.clientName }) }}
      </p>
      <span class="flex shrink-0 items-center gap-1 text-muted"
        ><AppIcon name="lock" :size="14" />{{ t("customerView.viewOnly") }}</span
      >
      <BannerAction kind="no" :label="t('customerView.exit')" @press="closeCustomerView" />
    </section>
  </div>
</template>
