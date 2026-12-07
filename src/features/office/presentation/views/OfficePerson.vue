<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { mayOpen } from '@core/permissions'
import { sectionIds } from '@core/settings'

import AppIcon from '@/shared/AppIcon.vue'
import { businessBadge } from '@/shared/brand'
import { openCustomerView } from '@/shared/customerView'
import { isNotAllowed } from '@/shared/notAllowed'
import { useNotificationBell } from '@/shared/notificationBell'
import ProfileMenu from '@/shared/ProfileMenu.vue'
import { useOfficeSessionQuery, useRoutesQuery, useSeeAsCustomer } from '../../data/queries'
import { sectionsFor } from '../../model/settings'
import LocationPicker from '../components/LocationPicker.vue'

/**
 * The bell and the person signed in, with the menu's ways into Payments, the business's settings, the
 * driver's screen, and seeing a location as its customers do (picked from every location, by its
 * name or its client's), for whoever may open them. At the end of the top bar, or of the bottom toolbar.
 */
const { t } = useI18n()
const bell = useNotificationBell()
const session = useOfficeSessionQuery()
const held = computed(() => session.data.value?.permissions ?? [])
const drives = computed(() => mayOpen(held.value, 'drive'))
const paysIn = computed(() => held.value.includes('payments.manage'))
const keepsSettings = computed(() => sectionsFor(sectionIds, held.value).length > 0)

const sees = computed(() => held.value.includes('office.open'))
const route = useRoute()
const router = useRouter()
const book = useRoutesQuery()
const seeing = useSeeAsCustomer()
const picker = useTemplateRef('picker')
const seeError = ref<string>()
const locations = computed(() => [...(book.data.value?.locations ?? [])].sort((a, b) => a.clientName.localeCompare(b.clientName) || a.name.localeCompare(b.name)))
function pickPlace(close: () => void) {
  close()
  seeError.value = undefined
  picker.value?.open()
}
function see(locationId: string) {
  if (seeing.isPending.value) return
  seeError.value = undefined
  seeing.mutate(locationId, {
    onSuccess: (view) => openCustomerView({ ...view, back: router.resolve(route.fullPath).href }),
    onError: (failure) => (seeError.value = isNotAllowed(failure) ? t('common.notAllowed') : t('customerView.failed')),
  })
}
</script>

<template>
  <component :is="bell" v-if="bell" />
  <ProfileMenu class="desk:-mr-1" :person="session.data.value?.person" :business="businessBadge(session.data.value?.brand)">
    <template #links="{ close }">
      <RouterLink v-if="paysIn" :to="{ name: 'office-payments' }" class="pressable flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left active:bg-tap" @click="close">
        <AppIcon name="cash" :size="20" />
        <span>{{ t('office.payments.title') }}</span>
      </RouterLink>
      <RouterLink v-if="keepsSettings" :to="{ name: 'office-settings' }" class="pressable flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left active:bg-tap" @click="close">
        <AppIcon name="store" :size="20" />
        <span>{{ t('businessSettings.open') }}</span>
      </RouterLink>
 <button v-if="sees" type="button" class="pressable flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left active:bg-tap" @click="pickPlace(close)">
        <AppIcon name="eye" :size="20" />
        <span>{{ t('customerView.title') }}</span>
      </button>
      <RouterLink v-if="drives" :to="{ name: 'drive-load' }" class="pressable flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left active:bg-tap" @click="close">
        <AppIcon name="truck" :size="20" />
        <span>{{ t('office.driverScreen') }}</span>
      </RouterLink>
    </template>
  </ProfileMenu>
  <LocationPicker v-if="sees" ref="picker" :title="t('customerView.title')" :none="t('businessSettings.clients.empty')" :locations="locations" :error="seeError" @pick="see" />
</template>
