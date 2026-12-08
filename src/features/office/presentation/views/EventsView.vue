<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useClientQuery } from '../../data/queries'
import EventsPane from './EventsPane.vue'
import OfficeLayout from './OfficeLayout.vue'

/**
 * A client's or one location's Notifications and events, on a page of its own: what its customers
 * see on the order page and how they are told, over what the business says, and who at the location
 * hears of each order. Back goes to the client or the location it was opened from.
 */
const props = defineProps<{ clientId: string; locationId?: string }>()
const { t } = useI18n()
const detail = useClientQuery(computed(() => props.clientId))
const place = computed(() => (props.locationId ? { locationId: props.locationId } : { clientId: props.clientId }))
const name = computed(() => (props.locationId ? detail.data.value?.locations.find((item) => item.id === props.locationId)?.name : detail.data.value?.client.name))
const back = computed(() => (props.locationId ? { name: 'office-client-location', params: { clientId: props.clientId, locationId: props.locationId } } : { name: 'office-client', params: { clientId: props.clientId } }))
</script>

<template>
  <OfficeLayout :title="t('events.title')" :back="back">
    <div class="mx-auto w-full max-w-[56rem] px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] desk:px-6 desk:pt-6">
      <p v-if="name" class="mb-3 font-semibold [overflow-wrap:anywhere]">{{ name }}</p>
      <div class="ui-card overflow-hidden rounded-lg">
        <EventsPane :place="place" />
      </div>
    </div>
  </OfficeLayout>
</template>
