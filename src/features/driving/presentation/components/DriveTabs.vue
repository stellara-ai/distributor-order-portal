<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { type LocationQueryRaw, RouterLink } from 'vue-router'

import AppIcon from '@/shared/AppIcon.vue'

/** The driver's two places, always at the bottom under the thumb: what to load, and where to go. */
defineProps<{ query: LocationQueryRaw }>()
const { t } = useI18n()

const tab = 'pressable flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-sm font-semibold'
</script>

<template>
  <nav
    class="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-chosen pb-[env(safe-area-inset-bottom,0px)]"
    :aria-label="t('drive.tabs')"
  >
    <div class="mx-auto flex max-w-2xl">
      <RouterLink :to="{ name: 'drive-load', query }" :class="tab" class="text-muted" exact-active-class="!text-brand-text">
        <AppIcon name="box" :size="28" />
        <span>{{ t('drive.load.tab') }}</span>
      </RouterLink>
      <RouterLink :to="{ name: 'drive-stops', query }" :class="tab" class="text-muted" exact-active-class="!text-brand-text">
        <AppIcon name="truck" :size="28" />
        <span>{{ t('drive.stops.tab') }}</span>
      </RouterLink>
    </div>
  </nav>
</template>
