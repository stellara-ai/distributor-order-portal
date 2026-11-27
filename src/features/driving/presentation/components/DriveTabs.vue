<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { type LocationQueryRaw, RouterLink } from 'vue-router'

import AppIcon, { type IconName } from '@/shared/AppIcon.vue'
import { useBottomChrome } from '@/shared/bottomChrome'

/**
 * The driver's two places, always at the bottom under the thumb: what to load, and where to go.
 * The open one is plain to see without color: a filled pill behind its icon and a bold name; in
 * high contrast the pill is solid and the name underlined.
 */
defineProps<{ query: LocationQueryRaw }>()
const { t } = useI18n()
const nav = useTemplateRef('nav')
useBottomChrome(nav)

const tabs = computed<{ name: string; icon: IconName; label: string }[]>(() => [
  { name: 'drive-load', icon: 'box', label: t('drive.load.tab') },
  { name: 'drive-stops', icon: 'truck', label: t('drive.stops.tab') },
])
</script>

<template>
  <nav
    ref="nav"
    class="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-chosen pb-[env(safe-area-inset-bottom,0px)] hc:border-t-2 hc:border-ink"
    :aria-label="t('drive.tabs')"
  >
    <div class="mx-auto flex max-w-2xl">
      <RouterLink v-for="tab in tabs" :key="tab.name" v-slot="{ href, navigate, isExactActive }" :to="{ name: tab.name, query }" custom>
        <a
          :href="href"
          class="pressable flex min-h-16 flex-1 flex-col items-center justify-center gap-1 py-1.5 text-sm"
          :class="isExactActive ? 'font-bold text-ink' : 'font-semibold text-muted'"
          :aria-current="isExactActive ? 'page' : undefined"
          @click="navigate"
        >
          <span
            class="flex h-8 w-16 items-center justify-center rounded-full transition-colors duration-150"
            :class="isExactActive ? 'bg-secondary-tint text-secondary-text hc:bg-ink hc:text-ground' : ''"
          >
            <AppIcon :name="tab.icon" :size="26" />
          </span>
          <span :class="isExactActive ? 'hc:underline hc:decoration-2 hc:underline-offset-4' : ''">{{ tab.label }}</span>
        </a>
      </RouterLink>
    </div>
  </nav>
</template>
