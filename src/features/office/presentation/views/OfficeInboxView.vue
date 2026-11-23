<script setup lang="ts">
import { useDesk } from '@/shared/useDesk'
import DeskInbox from './DeskInbox.vue'
import PhoneQueue from './PhoneQueue.vue'

/** The office's orders: the table beside the open order on a desk, "Confirm and next" on a phone. */
const desk = useDesk()
</script>

<template>
  <DeskInbox v-if="desk" />
  <PhoneQueue v-else />
</template>
