<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

/**
 * Where the office is among the orders still to invoice, read at a glance while swiping: one
 * segment per order waiting, the one on screen in the business's color, the others outlined. The
 * words and the bar count the same orders ("2 of 5 to invoice"), and a screen reader hears those
 * words; how many are invoiced today sits beside them as a plain number. Past `MOST` orders the
 * segments would be too thin to read, so the bar fills up to the one on screen instead. With
 * nothing waiting, it says how many were invoiced, on a full bar.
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
const said = computed(() => (position ? t('office.queuePosition', { at: position, total: waiting }) : t('office.progress', { confirmed: invoiced, total: invoiced })))
const segmented = computed(() => position !== undefined && waiting <= MOST)
const filled = computed(() => (position ? (position / waiting) * 100 : 100))
</script>

<template>
  <div>
    <p class="flex items-baseline justify-between gap-3 text-sm">
      <span class="tabular font-semibold" aria-live="polite">{{ said }}</span>
      <span v-if="position" class="tabular shrink-0 text-muted">{{ t('office.invoicedCount', invoiced) }}</span>
    </p>
    <div
      class="mt-1.5 h-2"
      role="progressbar"
      :aria-valuenow="position ?? invoiced"
      aria-valuemin="0"
      :aria-valuemax="position ? waiting : invoiced"
      :aria-label="said"
    >
      <div v-if="segmented" class="flex h-full gap-1">
        <span
          v-for="at in waiting"
          :key="at"
          class="h-full min-w-0 flex-1 rounded-sm transition-colors duration-150"
          :class="at === position ? 'bg-brand' : 'border border-edge'"
        />
      </div>
      <div v-else class="h-full overflow-hidden rounded-sm border border-edge">
        <div class="h-full transition-[width] duration-150" :class="position ? 'bg-brand' : 'bg-ok'" :style="{ width: `${filled}%` }" />
      </div>
    </div>
  </div>
</template>
