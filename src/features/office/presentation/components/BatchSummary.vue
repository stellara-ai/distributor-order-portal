<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import { useFormat } from '@/shared/format'
import type { OfficeOrder } from '../../model'
import { batchTotals, hasChefNote } from './inbox'

/** Beside "Confirm all": what its orders add up to, for how many clients, and how many have a note from the chef. */
const props = defineProps<{ orders: OfficeOrder[] }>()

const { t } = useI18n()
const format = useFormat()
const totals = computed(() => batchTotals(props.orders))
const withNote = computed(() => props.orders.filter(hasChefNote).length)
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
    <p class="tabular">
      <span class="font-bold whitespace-nowrap">{{ format.money(totals.total) }}</span>{{ t('order.summary.separator')
      }}<span class="whitespace-nowrap">{{ t('office.clients', totals.clients) }}</span>
    </p>
    <p v-if="withNote > 0" class="flex items-center gap-1.5 font-semibold">
      <AppIcon name="note" :size="16" class="shrink-0" />{{ t('office.withNote', withNote) }}
    </p>
  </div>
</template>
