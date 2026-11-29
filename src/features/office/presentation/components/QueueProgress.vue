<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

/**
 * The day's orders as one bar, in the order of work: those invoiced fill it from the left, and
 * those still waiting follow in the queue's order. The fill grows only when an order is invoiced;
 * a dot marks the order on screen and follows the swipe, so moving through the queue never looks
 * like work done. It reads the same for three orders or three hundred. The words carry the exact
 * numbers ("2 of 5 to invoice · 3 invoiced"), and a screen reader hears them. With nothing
 * waiting, it says how many were invoiced, on a full bar.
 */
const { invoiced, waiting, position, at } = defineProps<{
  invoiced: number
  /** Orders still to invoice, the one on screen included. */
  waiting: number
  /** The one on screen among those waiting, from 1; none when nothing waits. */
  position?: number
  /** Where a swipe has the queue now, from 0 and between orders while it moves; the dot follows it. */
  at?: number
}>()
const { t } = useI18n()

const total = computed(() => invoiced + waiting)
const said = computed(() => (position ? t('office.queuePosition', { at: position, total: waiting }) : t('office.progress', { confirmed: invoiced, total: invoiced })))
const done = computed(() => t('office.invoicedCount', invoiced))
const filled = computed(() => (total.value === 0 ? 0 : (invoiced / total.value) * 100))
/** The order on screen along what is left: the first waiting sits where the green ends, the last at the bar's end. */
const dot = computed(() => {
  if (!position || total.value === 0) return undefined
  if (waiting === 1) return 100
  const place = Math.min(Math.max(at ?? position - 1, 0), waiting - 1)
  return filled.value + (100 - filled.value) * (place / (waiting - 1))
})
/** While a swipe moves the dot it follows the finger; otherwise it glides to its place. */
const tracking = computed(() => at !== undefined)
</script>

<template>
  <div>
    <p class="flex items-baseline justify-between gap-3 text-sm">
      <span class="tabular font-semibold" aria-live="polite">{{ said }}</span>
      <span v-if="position" class="tabular shrink-0 text-muted">{{ done }}</span>
    </p>
    <div
      class="relative mt-2.5 mb-1 h-1.5 rounded-full bg-track"
      role="progressbar"
      :aria-valuenow="invoiced"
      aria-valuemin="0"
      :aria-valuemax="total"
      :aria-label="said"
      :aria-valuetext="position ? `${said} · ${done}` : said"
    >
      <div
        class="h-full rounded-full bg-ok motion-safe:transition-[width] motion-safe:duration-500 motion-safe:ease-drawer"
        :style="{ width: `${waiting === 0 ? 100 : filled}%` }"
      />
      <div
        v-if="dot !== undefined"
        data-dot
        class="pointer-events-none absolute inset-0"
        :class="tracking ? '' : 'motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-drawer'"
        :style="{ transform: `translateX(${dot}%)` }"
      >
        <span class="absolute top-1/2 left-0 size-3.5 -translate-1/2 rounded-full bg-brand ring-2 ring-chosen" />
      </div>
    </div>
  </div>
</template>
