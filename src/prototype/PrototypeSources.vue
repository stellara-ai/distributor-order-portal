<script setup lang="ts">
import { useQueryClient } from '@tanstack/vue-query'
import { provide } from 'vue'

import { officeSourceKey } from '@/features/office/data/source'
import { createOfficePrototypeSource } from '@/features/office/prototype/officePrototypeSource'
import { orderingSourceKey } from '@/features/ordering/data/source'
import { createPrototypeSource } from '@/features/ordering/prototype/prototypeSource'
import type { DatasetId } from './fixtures'

// The chef's and the office's screens on the same invented data. Re-created (by
// its key) whenever the prototype's settings change, so every screen below starts
// again on the new data.
const props = defineProps<{ dataset: DatasetId; failFirstSend: boolean; isOffline: () => boolean }>()

const queryClient = useQueryClient()
provide(
  orderingSourceKey,
  createPrototypeSource(props.dataset, {
    failFirstSend: props.failFirstSend,
    isOffline: props.isOffline,
    onSaved: () => queryClient.invalidateQueries({ queryKey: ['office'] }),
  }),
)
provide(
  officeSourceKey,
  createOfficePrototypeSource(props.dataset, {
    isOffline: props.isOffline,
    onSaved: () => queryClient.invalidateQueries({ queryKey: ['ordering'] }),
  }),
)
</script>

<template>
  <slot />
</template>
