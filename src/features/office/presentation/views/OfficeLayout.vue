<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import { mayOpen } from '@core/permissions'
import { sectionIds } from '@core/settings'

import { useBusinessBrand } from '@/shared/barMark'
import ProfileMenu from '@/shared/ProfileMenu.vue'
import AppIcon from '@/shared/AppIcon.vue'
import { businessBadge } from '@/shared/brand'
import BottomActionBar from '@/shared/BottomActionBar.vue'
import BusinessName from '@/shared/BusinessName.vue'
import { useConnection } from '@/shared/connection'
import { usePageTitle } from '@/shared/pageTitle'
import { useDesk } from '@/shared/useDesk'
import { useNotificationBell } from '@/shared/notificationBell'
import { useLiveOrders, useOfficeSessionQuery } from '../../data/queries'
import { sectionsFor } from '../../model/settings'
import InvoiceProblems from './InvoiceProblems.vue'
import OfficeNotice from './OfficeNotice.vue'

/**
 * The frame of the office's order screens: the brand bar with the screen's title
 * and the person signed in, the connection notice, the screen, and on a phone an action bar
 * held under the thumb (the `bar` slot), which takes its own room after the screen. The notice after Confirm sits just above
 * that bar, or floats at the bottom where there is none.
 */
const bell = useNotificationBell()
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
  /** The end of the title that is never cut short (an order's number): the words before it give way first. */
  titleKeeps?: string
}>()

const { t } = useI18n()
const online = useConnection()
const desk = useDesk()
const session = useOfficeSessionQuery()
usePageTitle(() => props.title)
/** The title's words before the part it keeps, when it ends with that part. */
const titleLead = computed(() => (props.titleKeeps && props.title.endsWith(props.titleKeeps) ? props.title.slice(0, -props.titleKeeps.length) : undefined))
const mark = useBusinessBrand(() => session.data.value?.brand)
const held = computed(() => session.data.value?.permissions ?? [])
/** The links to other parts show only to whoever may open them. */
const drives = computed(() => mayOpen(held.value, 'drive'))
const keepsSettings = computed(() => sectionsFor(sectionIds, held.value).length > 0)
</script>

<template>
  <div :class="{ 'office-desk': desk }" class="flex min-h-dvh flex-col bg-ground text-ink desk:h-[calc(100dvh-var(--prototype-strip,0px))] desk:min-h-0">
    <!-- Paints the brand color under the status bar of an installed app. -->
    <div class="fixed inset-x-0 top-0 z-30 h-[env(safe-area-inset-top,0px)] bg-bar" aria-hidden="true" />
    <header class="bg-bar hc:border-b hc:border-bar-edge px-2 pt-[env(safe-area-inset-top,0px)] text-on-bar desk:px-0">
      <div class="mx-auto flex min-h-14 max-w-[112.5rem] items-center gap-2 desk:px-6 wider:px-8">
        <RouterLink
          v-if="back"
          :to="back"
          class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press"
          :aria-label="t('office.back')"
        >
          <AppIcon name="chevron-left" />
        </RouterLink>
        <template v-if="titleInPage">
          <BusinessName class="min-w-0 shrink" :name="session.data.value?.brand?.name" :mark="mark" />
          <h1 class="ml-2 truncate border-l border-bar-edge py-1.5 pl-4 text-lg leading-none font-semibold wide:hidden">{{ title }}</h1>
          <span class="flex-1" />
        </template>
        <template v-else>
          <h1 v-if="titleLead !== undefined" class="flex min-w-0 flex-1 text-lg font-bold whitespace-pre" :class="back ? 'px-1' : 'px-2 desk:px-0'">
            <span class="sr-only">{{ title }}</span><span class="min-w-0 truncate" aria-hidden="true">{{ titleLead }}</span><span class="shrink-0" aria-hidden="true">{{ titleKeeps }}</span>
          </h1>
          <h1 v-else class="min-w-0 flex-1 truncate text-lg font-bold" :class="[back ? 'px-1' : 'px-2 desk:px-0', titleHidden ? 'sr-only' : '']">{{ title }}</h1>
          <span v-if="titleHidden" class="flex-1" />
        </template>
        <slot name="actions" />
        <!-- On a desk only, where the bar has room: a phone reaches it from the menu. -->
        <RouterLink
          v-if="drives"
          :to="{ name: 'drive-load' }"
          class="pressable hidden size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press desk:flex"
          :aria-label="t('office.driverScreen')"
          :title="t('office.driverScreen')"
        >
          <AppIcon name="truck" />
        </RouterLink>
        <component :is="bell" v-if="bell" />
        <ProfileMenu class="desk:-mr-1" :person="session.data.value?.person" :business="businessBadge(session.data.value?.brand)">
          <template #links="{ close }">
            <RouterLink v-if="keepsSettings" :to="{ name: 'office-settings' }" class="pressable flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left active:bg-tap" @click="close">
              <AppIcon name="store" :size="20" />
              <span>{{ t('businessSettings.open') }}</span>
            </RouterLink>
            <RouterLink v-if="drives" :to="{ name: 'drive-load' }" class="pressable flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left active:bg-tap" @click="close">
              <AppIcon name="truck" :size="20" />
              <span>{{ t('office.driverScreen') }}</span>
            </RouterLink>
          </template>
        </ProfileMenu>
      </div>
    </header>

    <p
      v-if="!online"
      class="flex items-center gap-2 bg-waiting-tint px-4 py-2.5 text-sm font-semibold text-waiting"
      role="status"
    >
      <AppIcon name="offline" :size="20" />
      <span>{{ t('office.offline') }}</span>
    </p>

    <InvoiceProblems />

    <main class="isolate min-h-0 flex-1">
      <slot />
    </main>

    <BottomActionBar v-if="$slots.bar" class="px-4 pt-2.5 desk:fixed">
      <template #notice><div class="mx-auto max-w-[46rem]"><OfficeNotice :floating="false" /></div></template>
      <div class="mx-auto max-w-[46rem]"><slot name="bar" /></div>
    </BottomActionBar>
    <OfficeNotice v-else :floating="true" />
  </div>
</template>
