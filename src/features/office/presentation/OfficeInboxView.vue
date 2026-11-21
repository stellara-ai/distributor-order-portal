<script setup lang="ts">
import { deskQuery, useMediaQuery } from '@/shared/useMediaQuery'
import DeskInbox from './DeskInbox.vue'
import PhoneQueue from './PhoneQueue.vue'

/** The office's orders: the table beside the open order on a desk, "Confirm and next" on a phone. */
const desk = useMediaQuery(deskQuery)
</script>

<template>
  <DeskInbox v-if="desk" />
  <PhoneQueue v-else />
</template>
