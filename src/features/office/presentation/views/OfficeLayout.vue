<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import { mayOpen } from '@core/permissions'

import { useBusinessBrand } from '@/shared/barMark'
import AppIcon from '@/shared/AppIcon.vue'
import BottomActionBar from '@/shared/BottomActionBar.vue'
import BusinessName from '@/shared/BusinessName.vue'
import { useConnection } from '@/shared/connection'
import { usePageTitle } from '@/shared/pageTitle'
import { useDesk } from '@/shared/useDesk'
import { vTopBar } from '@/shared/topBar'
import { useLiveOrders, useOfficeSessionQuery } from '../../data/queries'
import InvoiceProblems from './InvoiceProblems.vue'
import OfficeNotice from './OfficeNotice.vue'
import OfficePerson from './OfficePerson.vue'
import OfficeToolbar from './OfficeToolbar.vue'

/**
 * The frame of the office's order screens: the brand bar with the screen's title
 * and the person signed in, the connection notice, the screen, and on a phone an action bar
 * held under the thumb (the `bar` slot), which takes its own room after the screen. The notice after Confirm sits just above
 * that bar, or floats at the bottom where there is none.
 */
// New and changed orders arrive live on every office screen.
useLiveOrders()
const props = defineProps<{
  title: string
  /** Where the back arrow goes. No arrow when absent. */
  back?: RouteLocationRaw
  /** The screen shows its own title where there is room: the bar leads with the business's name, and has the title only below that width. */
  titleInPage?: boolean
  /** The screen's own views (its tabs) say where the person is: the bar keeps its room for actions; the title stays for screen readers and the browser tab. */
  titleHidden?: boolean
  /** On a phone and an upright tablet the bar's buttons, the back arrow first and the person last, sit at the bottom under the thumb, and the top bar goes. */
  toolbar?: boolean
}>()

const { t } = useI18n()
const online = useConnection()
const desk = useDesk()
const session = useOfficeSessionQuery()
usePageTitle(() => props.title)
const mark = useBusinessBrand(() => session.data.value?.brand)
/** The driver's screen, on a desk's bar, only for whoever may open it. */
const drives = computed(() => mayOpen(session.data.value?.permissions ?? [], 'drive'))
const atBottom = computed(() => props.toolbar && !desk.value)
const backLink = 'pressable flex size-11 shrink-0 items-center justify-center rounded-lg ui-bar-button'
</script>

<template>
  <div :class="{ 'office-desk': desk }" class="ui-page flex min-h-dvh flex-col text-ink desk:h-[calc(100dvh-var(--prototype-strip,0px))] desk:min-h-0">
    <!-- Paints the brand color under the status bar of an installed app. -->
    <div v-if="atBottom" class="fixed inset-x-0 top-0 z-30 h-[env(safe-area-inset-top,0px)] bg-bar" aria-hidden="true" />
    <header v-if="!atBottom" v-top-bar class="ui-top-bar hc:border-b hc:border-bar-edge px-2 pt-[env(safe-area-inset-top,0px)] text-on-bar desk:px-0">
      <div class="mx-auto flex min-h-14 max-w-[112.5rem] items-center gap-2 desk:px-6 wider:px-8">
        <RouterLink v-if="back" :to="back" :class="backLink" :aria-label="t('office.back')">
          <AppIcon name="chevron-left" />
        </RouterLink>
        <template v-if="titleInPage">
          <BusinessName class="min-w-0 shrink" :name="session.data.value?.brand?.name" :mark="mark" />
          <h1 class="ml-2 truncate border-l border-bar-edge py-1.5 pl-4 text-lg leading-none font-semibold wide:hidden">{{ title }}</h1>
          <span class="flex-1" />
        </template>
        <template v-else>
          <h1 class="min-w-0 flex-1 truncate text-lg font-bold" :class="[back ? 'px-1' : 'px-2 desk:px-0', titleHidden ? 'sr-only' : '']">{{ title }}</h1>
          <span v-if="titleHidden" class="flex-1" />
        </template>
        <slot name="actions" />
        <!-- On a desk only, where the bar has room: a phone reaches it from the menu. -->
        <RouterLink
          v-if="drives"
          :to="{ name: 'drive-load' }"
          class="pressable hidden size-11 shrink-0 items-center justify-center rounded-lg ui-bar-button desk:flex"
          :aria-label="t('office.driverScreen')"
          :title="t('office.driverScreen')"
        >
          <AppIcon name="truck" />
        </RouterLink>
        <OfficePerson />
      </div>
    </header>
    <h1 v-else class="sr-only">{{ title }}</h1>

    <p
      v-if="!online"
      class="flex items-center gap-2 bg-waiting-tint px-4 py-2.5 text-sm font-semibold text-waiting"
      role="status"
    >
      <AppIcon name="offline" :size="20" />
      <span>{{ t('office.offline') }}</span>
    </p>

    <InvoiceProblems />

    <main class="isolate min-h-0 flex-1" :class="{ 'pt-[env(safe-area-inset-top,0px)]': atBottom }">
      <slot />
    </main>

    <BottomActionBar v-if="$slots.bar" class="desk:fixed" :class="atBottom ? '' : 'pt-2.5'">
      <template #notice><div class="px-4"><div class="mx-auto max-w-[46rem]"><OfficeNotice :floating="false" /></div></div></template>
      <div class="px-4"><div class="mx-auto max-w-[46rem]"><slot name="bar" /></div></div>
      <!-- With an action bar, the toolbar is under it, the two one piece at the bottom. -->
      <template v-if="atBottom" #below>
        <OfficeToolbar :back="back" embedded><slot name="actions" /></OfficeToolbar>
      </template>
    </BottomActionBar>
    <OfficeNotice v-else :floating="true" />
    <OfficeToolbar v-if="atBottom && !$slots.bar" :back="back"><slot name="actions" /></OfficeToolbar>
  </div>
</template>
