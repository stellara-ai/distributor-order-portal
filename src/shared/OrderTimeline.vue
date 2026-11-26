<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { PastOrder } from '@core/order'

import { useDeliveryTime } from './deliveryTime'
import { useFormat } from './format'
import type { AppLocale } from './i18n'
import { type ChangeDetail, type ChangedItem, orderTimeline, type TimelineEntry } from './orderTimeline'
import { removalReasonLabel } from './removalReason'

/**
 * What happened to the order, oldest first: when, what, who, and under a change what it did.
 * Where there is room, three columns like a signing record; on a phone each entry stacks,
 * when and who above what happened.
 */
const props = defineProps<{ order: PastOrder }>()

const { t, locale } = useI18n()
const format = useFormat()
const { shortText } = useDeliveryTime()
const entries = computed(() => orderTimeline(props.order))

function what({ action }: TimelineEntry): string {
  const said: Record<TimelineEntry['action'], string> = {
    ordered: t('order.timeline.ordered'),
    changed: t('order.timeline.changed'),
    cancelAsked: t('order.timeline.cancelAsked'),
    cancelDeclined: t('order.timeline.cancelDeclined'),
    productsChanged: t('order.timeline.productsChanged'),
    dayChanged: t('order.timeline.dayChanged'),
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

const nameOf = (item: ChangedItem) => (typeof item === 'string' ? item : item[locale.value as AppLocale])

/** "Whole milk 4 → 6", "Eggs +1, instead of Milk", "Bread removed, out of stock", "Day Wed → Fri". */
function detailText(detail: ChangeDetail): string {
  if (detail.kind === 'quantity') return `${nameOf(detail.item)} ${format.quantity(detail.from)} → ${format.quantity(detail.to)}`
  if (detail.kind === 'added') {
    const added = `${nameOf(detail.item)} +${format.quantity(detail.quantity)}`
    return detail.instead ? `${added}${t('order.summary.separator')}${t('order.timeline.instead', { name: nameOf(detail.instead) })}` : added
  }
  if (detail.kind === 'removed') {
    const removed = t('order.timeline.removed', { name: nameOf(detail.item) })
    return detail.reason ? `${removed}${t('order.summary.separator')}${removalReasonLabel(t, detail.reason)}` : removed
  }
  if (detail.kind === 'day') return t('order.timeline.day', { from: format.day(detail.from), to: format.day(detail.to) })
  if (detail.kind === 'time') {
    const any = t('deliveryTime.any')
    return t('order.timeline.time', { from: detail.from ? shortText(detail.from) : any, to: detail.to ? shortText(detail.to) : any })
  }
  return t('order.timeline.note')
}
</script>

<template>
  <section class="@container/timeline" :aria-label="t('order.timeline.label')">
    <div class="hidden grid-cols-[9rem_minmax(0,1fr)_minmax(0,9rem)] gap-x-4 border-b border-line pb-1 text-xs font-semibold text-muted @min-[30rem]/timeline:grid">
      <span>{{ t('order.timeline.when') }}</span>
      <span>{{ t('order.timeline.what') }}</span>
      <span>{{ t('order.timeline.who') }}</span>
    </div>
    <ol class="text-sm">
      <li
        v-for="entry in entries"
        :key="`${entry.action}-${entry.at}`"
        class="grid gap-x-4 border-b border-line py-1.5 last:border-b-0 @min-[30rem]/timeline:grid-cols-[9rem_minmax(0,1fr)_minmax(0,9rem)]"
      >
        <!-- A phone: when and who on one line. -->
        <span class="text-muted [overflow-wrap:anywhere] @min-[30rem]/timeline:hidden">
          <time :datetime="entry.at" class="tabular">{{ format.dateTime(entry.at) }}</time>{{ t('order.summary.separator') }}{{ entry.by ?? t('order.timeline.office') }}
        </span>
        <time :datetime="entry.at" class="tabular hidden text-muted @min-[30rem]/timeline:block">{{ format.dateTime(entry.at) }}</time>
        <span class="min-w-0">
          <span class="font-semibold">{{ what(entry) }}</span>
          <ul v-if="entry.details?.length" class="mt-0.5 text-muted">
            <li v-for="(detail, index) in entry.details" :key="index" class="[overflow-wrap:anywhere]">{{ detailText(detail) }}</li>
          </ul>
        </span>
        <span class="hidden text-muted [overflow-wrap:anywhere] @min-[30rem]/timeline:block">{{ entry.by ?? t('order.timeline.office') }}</span>
      </li>
    </ol>
  </section>
</template>
