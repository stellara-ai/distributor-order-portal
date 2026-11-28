<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

/**
 * Where the office is in today's invoicing, read at a glance while swiping: one segment per order,
 * green for each invoiced, the business's color for the one on screen, grey for those waiting.
 * The words say where the one on screen stands among those waiting ("2 of 5 to invoice"), and how
 * many are invoiced. Past `MOST` segments they would be too thin to read, so the bar is filled
 * instead.
 */
const { invoiced, waiting, position } = defineProps<{
  invoiced: number
  /** Orders still to invoice, the one on screen included. */
  waiting: number
  /** The one on screen among those waiting, from 1; none when nothing waits. */
  position?: number
}>()
const { t } = useI18n()

const MOST = 20
const total = computed(() => invoiced + waiting)
const segmented = computed(() => total.value <= MOST)
type Segment = 'invoiced' | 'current' | 'waiting'
const segments = computed<Segment[]>(() => [
  ...Array.from({ length: invoiced }, (): Segment => 'invoiced'),
  ...Array.from({ length: waiting }, (_, at): Segment => (at + 1 === position ? 'current' : 'waiting')),
])
const look: Record<Segment, string> = {
  invoiced: 'bg-ok',
  current: 'bg-brand',
  waiting: 'bg-well hc:border hc:border-line-strong',
}
</script>

<template>
  <div>
    <p class="flex items-baseline justify-between gap-3 text-sm">
      <span class="tabular font-semibold" aria-live="polite">
        {{ position ? t('office.queuePosition', { at: position, total: waiting }) : t('office.progress', { confirmed: invoiced, total }) }}
      </span>
      <span v-if="position" class="tabular shrink-0 text-muted">{{ t('office.invoicedCount', invoiced) }}</span>
    </p>
    <div
      class="mt-1.5 h-2"
      role="progressbar"
      :aria-valuenow="invoiced"
      aria-valuemin="0"
      :aria-valuemax="total"
      :aria-label="t('office.progress', { confirmed: invoiced, total })"
    >
      <div v-if="segmented" class="flex h-full gap-[3px]">
        <span v-for="(segment, at) in segments" :key="at" class="h-full min-w-0 flex-1 rounded-[2px] transition-colors duration-150" :class="look[segment]" />
      </div>
      <div v-else class="h-full overflow-hidden rounded-lg bg-well">
        <div class="h-full rounded-lg bg-ok" :style="{ width: `${total > 0 ? (invoiced / total) * 100 : 0}%` }" />
      </div>
    </div>
  </div>
</template>
