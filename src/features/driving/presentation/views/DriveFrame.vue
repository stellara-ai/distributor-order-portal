<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import AppIcon from '@/shared/AppIcon.vue'
import { useBusinessBrand } from '@/shared/barMark'
import { businessBadge } from '@/shared/brand'
import { useConnection } from '@/shared/connection'
import { useNotificationBell } from '@/shared/notificationBell'
import { usePageTitle } from '@/shared/pageTitle'
import ProfileMenu from '@/shared/ProfileMenu.vue'
import { vTopBar } from '@/shared/topBar'
import { useDriveSessionQuery } from '../../data/queries'
import DayMenu from '../components/DayMenu.vue'
import DriveTabs from '../components/DriveTabs.vue'
import { useDriveDay } from './useDriveDay'

/**
 * The frame of the driver's screens: the business's bar (its colors, never Stellara's) led by the
 * day being looked at, which opens the choice of days, then the bell and the profile,
 * a notice when there is no signal, the screen, and the two tabs under the thumb. One column, as
 * wide as a phone held upright, on every screen.
 */
const props = defineProps<{
  title: string
  /** Where the back arrow goes; the tabs show only where there is none. */
  back?: RouteLocationRaw
}>()

const { t } = useI18n()
const online = useConnection()
const session = useDriveSessionQuery()
const { days, day, choose, dayQuery } = useDriveDay()
usePageTitle(() => props.title)
useBusinessBrand(() => session.data.value?.brand)
/** New and changed orders for today and tomorrow, as the office and chefs have theirs. */
const bell = useNotificationBell()
</script>

<template>
  <div class="ui-page flex min-h-dvh flex-col text-ink">
    <!-- Paints the brand color under the status bar of an installed app. -->
    <div class="fixed inset-x-0 top-0 z-30 h-[env(safe-area-inset-top,0px)] bg-bar" aria-hidden="true" />
    <header v-top-bar class="ui-top-bar px-2 pt-[env(safe-area-inset-top,0px)] text-on-bar hc:border-b hc:border-bar-edge">
      <div class="mx-auto flex min-h-14 max-w-2xl items-center gap-2">
        <RouterLink v-if="back" :to="back" class="pressable flex size-12 shrink-0 items-center justify-center rounded-lg ui-bar-button" :aria-label="t('drive.back')">
          <AppIcon name="chevron-left" :size="28" />
        </RouterLink>
        <h1 v-if="back" class="min-w-0 flex-1 truncate text-lg font-bold">{{ title }}</h1>
        <template v-else>
          <h1 class="sr-only">{{ title }}</h1>
          <div class="flex min-w-0 flex-1">
            <DayMenu v-if="days.data.value" :days="days.data.value.days" :today="days.data.value.today" :chosen="day" @choose="choose" />
          </div>
        </template>
        <component :is="bell" v-if="bell" />
        <ProfileMenu :person="session.data.value?.person" :business="businessBadge(session.data.value?.brand)">
          <!-- Only for someone who also works in the office; a driver's menu has no way into it. -->
          <template v-if="session.data.value?.office" #links="{ close }">
            <RouterLink :to="{ name: 'office-inbox' }" class="pressable flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left active:bg-tap" @click="close">
              <AppIcon name="inbox" :size="20" />
              <span>{{ t('drive.office') }}</span>
            </RouterLink>
          </template>
        </ProfileMenu>
      </div>
    </header>

    <p v-if="!online" class="flex items-center gap-2 bg-waiting-tint px-4 py-3 font-semibold text-waiting" role="status">
      <AppIcon name="offline" :size="22" />
      <span>{{ t('drive.offline') }}</span>
    </p>

    <main class="mx-auto w-full max-w-2xl flex-1 px-4 pt-4" :class="back ? 'pb-[calc(var(--shadow-room)+env(safe-area-inset-bottom,0px))]' : 'pb-[calc(6rem+env(safe-area-inset-bottom,0px))]'">
      <slot />
    </main>

    <DriveTabs v-if="!back" :query="dayQuery" />
  </div>
</template>
