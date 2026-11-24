<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import { applyBrand } from '@/shared/brand'
import SettingsDialog from '@/shared/SettingsDialog.vue'
import AppIcon from '@/shared/AppIcon.vue'
import { useConnection } from '@/shared/connection'
import { usePageTitle } from '@/shared/pageTitle'
import { useOfficeSessionQuery } from '../../data/queries'
import ConfirmNotice from './ConfirmNotice.vue'

/**
 * The frame of the office's order screens: the brand bar with the screen's title
 * and settings, the connection notice, the screen, and on a phone an action bar
 * held under the thumb (the `bar` slot), which takes its own room after the screen. The notice after Confirm sits just above
 * that bar, or floats at the bottom where there is none.
 */
const props = defineProps<{
  title: string
  /** Where the back arrow goes. No arrow when absent. */
  back?: RouteLocationRaw
}>()

const { t } = useI18n()
const online = useConnection()
const session = useOfficeSessionQuery()
usePageTitle(() => props.title)
const settings = ref<InstanceType<typeof SettingsDialog>>()

// The business's colours replace Stellara's defaults once the session arrives.
watch(() => session.data.value?.brand, applyBrand, { immediate: true })
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-ground text-ink desk:h-[calc(100dvh-var(--prototype-strip,0px))] desk:min-h-0">
    <!-- Paints the brand colour under the status bar of an installed app. -->
    <div class="fixed inset-x-0 top-0 z-30 h-[env(safe-area-inset-top,0px)] bg-bar" aria-hidden="true" />
    <header class="border-b border-bar-edge bg-bar px-2 pt-[env(safe-area-inset-top,0px)] text-on-bar desk:px-0">
      <div class="mx-auto flex min-h-14 max-w-[112.5rem] items-center gap-2 desk:px-6">
        <RouterLink
          v-if="back"
          :to="back"
          class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press"
          :aria-label="t('office.back')"
        >
          <AppIcon name="chevron-left" />
        </RouterLink>
        <h1 class="min-w-0 flex-1 truncate text-lg font-bold" :class="back ? 'px-1' : 'px-2 desk:px-0'">{{ title }}</h1>
        <slot name="actions" />
        <button
          type="button"
          class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press desk:-mr-2.5"
          :aria-label="t('settings.title')"
          @click="settings?.open()"
        >
          <AppIcon name="settings" />
        </button>
      </div>
      <SettingsDialog ref="settings">
        <template #default="{ close }">
          <section aria-labelledby="business-settings">
            <h3 id="business-settings" class="text-sm font-bold tracking-wide text-muted uppercase">{{ t('settings.business') }}</h3>
            <RouterLink
              :to="{ name: 'office-delivery-times' }"
              class="pressable mt-2 flex min-h-12 items-center gap-2 rounded-lg border border-edge px-3 font-semibold active:bg-well"
              @click="close"
            >
              <AppIcon name="clock" :size="20" />
              <span class="flex-1">{{ t('office.deliveryTimes.title') }}</span>
              <AppIcon name="chevron-right" :size="20" class="text-muted" />
            </RouterLink>
          </section>
        </template>
      </SettingsDialog>
    </header>

    <p
      v-if="!online"
      class="flex items-center gap-2 bg-waiting-tint px-4 py-2.5 text-sm font-semibold text-waiting"
      role="status"
    >
      <AppIcon name="offline" :size="20" />
      <span>{{ t('office.offline') }}</span>
    </p>

    <main class="min-h-0 flex-1">
      <slot />
    </main>

    <div
      v-if="$slots.bar"
      class="sticky inset-x-0 bottom-0 z-20 border-t desk:fixed border-line-strong bg-ground px-4 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]"
    >
      <ConfirmNotice :floating="false" />
      <slot name="bar" />
    </div>
    <ConfirmNotice v-else :floating="true" />
  </div>
</template>
