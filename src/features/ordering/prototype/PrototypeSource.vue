<script setup lang="ts">
import { provide } from 'vue'

import { orderingSourceKey } from '../data/source'
import type { DatasetId } from '@/prototype/fixtures'
import { createPrototypeSource } from './prototypeSource'

// Re-created (by its key) whenever the prototype's settings change, so every
// screen below starts again on the new data.
const props = defineProps<{ dataset: DatasetId; failFirstSend: boolean; isOffline: () => boolean }>()

provide(
  orderingSourceKey,
  createPrototypeSource(props.dataset, { failFirstSend: props.failFirstSend, isOffline: props.isOffline }),
)
</script>

<template>
  <slot />
</template>
