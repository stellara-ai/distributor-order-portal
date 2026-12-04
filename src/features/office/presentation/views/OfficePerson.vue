<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { mayOpen } from '@core/permissions'
import { sectionIds } from '@core/settings'

import AppIcon from '@/shared/AppIcon.vue'
import { businessBadge } from '@/shared/brand'
import { useNotificationBell } from '@/shared/notificationBell'
import ProfileMenu from '@/shared/ProfileMenu.vue'
import { useOfficeSessionQuery } from '../../data/queries'
import { sectionsFor } from '../../model/settings'

/**
 * The bell and the person signed in, with the menu's ways into the business's settings and the
 * driver's screen for whoever may open them. At the end of the top bar, or of the bottom toolbar.
 */
const { t } = useI18n()
const bell = useNotificationBell()
const session = useOfficeSessionQuery()
const held = computed(() => session.data.value?.permissions ?? [])
const drives = computed(() => mayOpen(held.value, 'drive'))
const keepsSettings = computed(() => sectionsFor(sectionIds, held.value).length > 0)
</script>

<template>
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
</template>
