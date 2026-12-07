<script setup lang="ts">
import { useQueryClient } from '@tanstack/vue-query'
import { provide } from 'vue'

import { drivingSourceKey } from '@/features/driving/data/source'
import { createDrivingPrototypeSource } from '@/features/driving/prototype/drivingPrototypeSource'
import { officeSourceKey } from '@/features/office/data/source'
import { createOfficePrototypeSource } from '@/features/office/prototype/officePrototypeSource'
import { notificationsSourceKey } from '@/features/notifications/data/source'
import NotificationBell from '@/features/notifications/presentation/views/NotificationBell.vue'
import NotificationChoices from '@/features/notifications/presentation/views/NotificationChoices.vue'
import SmsWelcome from '@/features/notifications/presentation/views/SmsWelcome.vue'
import { createNotificationsPrototypeSource } from '@/features/notifications/prototype/notificationsPrototypeSource'
import { notificationBellKey } from '@/shared/notificationBell'
import { notificationChoicesKey, smsWelcomeKey } from '@/shared/notificationChoices'
import { orderingSourceKey } from '@/features/ordering/data/source'
import { createPrototypeSource } from '@/features/ordering/prototype/prototypeSource'
import type { DatasetId } from './fixtures'

// The chef's, the office's and the driver's screens on the same invented data. Re-created (by
// its key) whenever the prototype's settings change, so every screen below starts
// again on the new data.
const props = defineProps<{ dataset: DatasetId; failFirstSend: boolean; isOffline: () => boolean }>()

const queryClient = useQueryClient()
const office = createOfficePrototypeSource(props.dataset, {
  isOffline: props.isOffline,
  onSaved: () => queryClient.invalidateQueries({ queryKey: ['ordering'] }),
})
provide(
  orderingSourceKey,
  createPrototypeSource(props.dataset, {
    failFirstSend: props.failFirstSend,
    isOffline: props.isOffline,
    onSaved: () => queryClient.invalidateQueries({ queryKey: ['office'] }),
    locationMoney: (locationId) => office.locationMoney(locationId),
  }),
)
provide(officeSourceKey, office)
provide(notificationsSourceKey, createNotificationsPrototypeSource())
provide(notificationBellKey, NotificationBell)
provide(notificationChoicesKey, NotificationChoices)
provide(smsWelcomeKey, SmsWelcome)
provide(drivingSourceKey, createDrivingPrototypeSource(props.dataset, { isOffline: props.isOffline }))
</script>

<template>
  <slot />
</template>
