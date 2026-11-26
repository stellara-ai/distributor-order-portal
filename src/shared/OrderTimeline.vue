<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { PastOrder } from '@core/order'

import { useFormat } from './format'
import { orderTimeline, type TimelineEntry } from './orderTimeline'

/** What happened to the order, oldest first, each said the same way: when · who · what. */
const props = defineProps<{ order: PastOrder }>()

const { t } = useI18n()
const format = useFormat()
const entries = computed(() => orderTimeline(props.order))

function what({ action, from }: TimelineEntry): string {
  if (action === 'dayChanged') return t('order.timeline.dayChanged', { day: from ? format.day(from) : '' })
  const said: Record<Exclude<TimelineEntry['action'], 'dayChanged'>, string> = {
    ordered: t('order.timeline.ordered'),
    changed: t('order.timeline.changed'),
    cancelAsked: t('order.timeline.cancelAsked'),
    cancelDeclined: t('order.timeline.cancelDeclined'),
    productsChanged: t('order.timeline.productsChanged'),
    invoiced: t('order.timeline.invoiced'),
    signedEarly: t('order.timeline.signedEarly'),
    signed: t('order.timeline.signed'),
    signedWithProblems: t('order.timeline.signedWithProblems'),
    signedNotChecked: t('order.timeline.signedNotChecked'),
    deliveredOnPaper: t('order.timeline.deliveredOnPaper'),
    delivered: t('order.timeline.delivered'),
  }
  return said[action]
}
</script>

<template>
  <section :aria-label="t('order.timeline.label')">
    <ol class="space-y-0.5 text-sm text-muted">
      <li v-for="entry in entries" :key="`${entry.action}-${entry.at}`" class="[overflow-wrap:anywhere]">
        <time :datetime="entry.at" class="tabular">{{ format.dateTime(entry.at) }}</time>{{ t('order.summary.separator') }}{{ entry.by ?? t('order.timeline.office') }}{{ t('order.summary.separator')
        }}<span class="font-semibold text-ink">{{ what(entry) }}</span>
      </li>
    </ol>
  </section>
</template>
