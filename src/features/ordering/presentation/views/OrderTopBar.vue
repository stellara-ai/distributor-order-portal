<script setup lang="ts">
import { type RouteLocationRaw, useRoute } from 'vue-router'

import { useBusinessBrand } from '@/shared/barMark'
import TopBar from '../components/TopBar.vue'
import ReminderButton from './ReminderButton.vue'
import { useOrder } from './useOrder'

/** The ordering screens' top bar, wired: the business's name and images, the person, the locations, and the reminder's clock. */
defineProps<{
  title: string
  titleHidden?: boolean
  back?: RouteLocationRaw
  backLabel?: string
  oneOrder?: boolean
  cart?: { count: number; label: string }
}>()

const order = useOrder()
const route = useRoute()
const mark = useBusinessBrand(() => order.session.data.value?.brand)
</script>

<template>
  <TopBar
    :title="title"
    :title-hidden="titleHidden"
    :back="back"
    :back-label="backLabel"
    :business-name="order.session.data.value?.brand?.name"
    :business-mark="mark"
    :person="order.session.data.value?.person"
    :locations="order.locations.value"
    :location="order.location.value"
    :one-order="oneOrder"
    :shopping="route.meta.tabs === 'order'"
    :cart="cart"
    @choose-location="order.setLocation"
  >
    <template #tools><ReminderButton /></template>
  </TopBar>
</template>
