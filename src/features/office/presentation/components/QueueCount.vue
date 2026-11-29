<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/**
 * Where the office is in the queue, as phones count pages ("1 / 10"), with how many are invoiced
 * today beside it. The count changes as each order comes to rest; a screen reader hears it in
 * words ("Order 1 of 10 to invoice"), since "1 / 10" read aloud says little.
 */
const { invoiced, waiting, position } = defineProps<{
  invoiced: number
  /** Orders still to invoice, the one on screen included. */
  waiting: number
  /** The one on screen among those waiting, from 1; none when nothing waits. */
  position?: number
}>()
const { t } = useI18n()
</script>

<template>
  <p class="tabular flex min-h-11 items-center gap-2.5 text-sm">
    <template v-if="position">
      <span class="sr-only" aria-live="polite">{{ t('office.queueSpoken', { at: position, total: waiting }) }}</span>
      <span class="font-semibold" aria-hidden="true">{{ t('office.queueCount', { at: position, total: waiting }) }}</span>
    </template>
    <span v-if="invoiced > 0" class="text-muted">{{ t('office.invoicedCount', invoiced) }}</span>
  </p>
</template>
