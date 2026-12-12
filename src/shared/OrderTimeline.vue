<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { PastOrder } from '@core/order'

import { useDeliveryTime } from './deliveryTime'
import AppIcon, { type IconName } from './AppIcon.vue'
import { useInvoiceOpener } from './invoiceOpener'
import type { HistoryRecord, InvoiceRef } from './orderHistory'
import { useFormat } from './format'
import type { AppLocale } from './i18n'
import { useBusinessName } from './businessName'
import { type ChangeDetail, type ChangedItem, eventOfAction, orderTimeline, type TimelineEntry, tuckedEvents } from './orderTimeline'
import MoneyStepDetail from './MoneyStepDetail.vue'
import { removalReasonLabel } from './removalReason'

/**
 * What happened to the order, oldest first, as a feed: under each day, what happened first,
 * its time beside it and who below, and under a change what it did. An icon on its status
 * color marks each kind of event, on a thin line that joins them. The same at every width.
 */
const props = defineProps<{
  order: PastOrder
  /** Its recorded steps, where read: every step with who did it; none readable leaves only its milestones. */
  records?: readonly HistoryRecord[]
}>()

const { t, locale } = useI18n()
const openInvoice = useInvoiceOpener()
/** The invoice that could not be opened, said beside its step. */
const unopened = ref<string>()
async function open(invoice: InvoiceRef) {
  if (!openInvoice) return
  unopened.value = undefined
  if (!(await openInvoice(invoice.id))) unopened.value = invoice.id
}
/** "Invoice 57", "Invoice 56, version 2". */
const invoiceName = (invoice: InvoiceRef) =>
  invoice.revision && invoice.revision > 1 ? t('order.timeline.invoiceVersion', { number: invoice.number, revision: invoice.revision }) : t('order.timeline.invoiceNumber', { number: invoice.number })
const format = useFormat()
const { shortText } = useDeliveryTime()
/** Steps of the events the business turned off on the order page: the office's, kept under Show all steps. */
const allSteps = ref(false)
const entries = computed(() => orderTimeline(props.order, props.records))
const tuckedOff = computed(() => tuckedEvents(props.records ?? []))
const isTucked = (entry: TimelineEntry) => tuckedOff.value.has(eventOfAction[entry.action])
const tucked = computed(() => entries.value.filter(isTucked).length)
const shown = computed(() => (allSteps.value ? entries.value : entries.value.filter((entry) => !isTucked(entry))))
/** Who did a step: the person, else the business's name where the reader is a customer, else the office. */
const businessName = useBusinessName()
const byWhom = (entry: TimelineEntry) => entry.by ?? businessName.value ?? t('order.timeline.office')

/** The entries under the day each happened, in the device's own calendar. */
const days = computed(() => {
  const grouped: { day: string; entries: (TimelineEntry & { time: string })[] }[] = []
  for (const entry of shown.value) {
    const { date, time } = format.dateAndTime(entry.at)
    const last = grouped.at(-1)
    if (last?.day === date) last.entries.push({ ...entry, time })
    else grouped.push({ day: date, entries: [{ ...entry, time }] })
  }
  return grouped
})

/** Each kind of event in the colors of the badges and flags: sent blue, invoiced green, changed teal, a problem red or amber, the rest neutral. */
const marks: Record<TimelineEntry['action'], { icon: IconName; tone: string }> = {
  ordered: { icon: 'send', tone: 'bg-new-tint text-new' },
  // Asked is a light red; approved, final, is solid.
  canceled: { icon: 'close', tone: 'bg-problem text-ground' },
  canceledByBusiness: { icon: 'close', tone: 'bg-problem text-ground' },
  invoiceUndone: { icon: 'repeat', tone: 'bg-well text-ink' },
  changed: { icon: 'edit', tone: 'bg-by-office-tint text-by-office' },
  productsChanged: { icon: 'edit', tone: 'bg-by-office-tint text-by-office' },
  dayChanged: { icon: 'calendar', tone: 'bg-by-office-tint text-by-office' },
  cancelAsked: { icon: 'close', tone: 'bg-problem-tint text-problem' },
  cancelWithdrawn: { icon: 'repeat', tone: 'bg-well text-ink' },
  cancelDeclined: { icon: 'check', tone: 'bg-well text-ink' },
  invoiced: { icon: 'check', tone: 'bg-ok-tint text-ok' },
  invoiceVoided: { icon: 'close', tone: 'bg-problem-tint text-problem' },
  invoiceCorrecting: { icon: 'edit', tone: 'bg-waiting-tint text-waiting' },
  invoiceReissued: { icon: 'check', tone: 'bg-ok-tint text-ok' },
  invoiceRevised: { icon: 'check', tone: 'bg-ok-tint text-ok' },
  signedEarly: { icon: 'note', tone: 'bg-well text-ink' },
  signed: { icon: 'truck', tone: 'bg-well text-ink' },
  signedWithProblems: { icon: 'alert', tone: 'bg-problem-tint text-problem' },
  signedNotChecked: { icon: 'alert', tone: 'bg-waiting-tint text-waiting' },
  signedFor: { icon: 'truck', tone: 'bg-well text-ink' },
  deliveredOnPaper: { icon: 'truck', tone: 'bg-well text-ink' },
  delivered: { icon: 'truck', tone: 'bg-well text-ink' },
  paidPart: { icon: 'cash', tone: 'bg-ok-tint text-ok' },
  paidInFull: { icon: 'cash', tone: 'bg-ok text-ground' },
  paymentTakenOff: { icon: 'alert', tone: 'bg-problem-tint text-problem' },
  credited: { icon: 'receipt-refund', tone: 'bg-by-office-tint text-by-office' },
  creditVoided: { icon: 'close', tone: 'bg-problem-tint text-problem' },
}

function what({ action }: TimelineEntry): string {
  const said: Record<TimelineEntry['action'], string> = {
    ordered: t('order.timeline.ordered'),
    canceled: t('order.timeline.canceled'),
    canceledByBusiness: t('order.timeline.canceledByBusiness'),
    invoiceUndone: t('order.timeline.invoiceUndone'),
    changed: t('order.timeline.changed'),
    cancelAsked: t('order.timeline.cancelAsked'),
    cancelWithdrawn: t('order.timeline.cancelWithdrawn'),
    cancelDeclined: t('order.timeline.cancelDeclined'),
    productsChanged: t('order.timeline.productsChanged'),
    dayChanged: t('order.timeline.dayChanged'),
    invoiced: t('order.timeline.invoiced'),
    invoiceVoided: t('order.timeline.invoiceVoided'),
    invoiceCorrecting: t('order.timeline.invoiceCorrecting'),
    invoiceReissued: t('order.timeline.invoiceReissued'),
    invoiceRevised: t('order.timeline.invoiceRevised'),
    signedEarly: t('order.timeline.signedEarly'),
    signed: t('order.timeline.signed'),
    signedWithProblems: t('order.timeline.signedWithProblems'),
    signedNotChecked: t('order.timeline.signedNotChecked'),
    signedFor: t('order.timeline.signedFor'),
    deliveredOnPaper: t('order.timeline.deliveredOnPaper'),
    delivered: t('order.timeline.delivered'),
    paidPart: t('order.timeline.paidPart'),
    paidInFull: t('order.timeline.paidInFull'),
    paymentTakenOff: t('order.timeline.paymentTakenOff'),
    credited: t('order.timeline.credited'),
    creditVoided: t('order.timeline.creditVoided'),
  }
  return said[action]
}

const nameOf = (item: ChangedItem) => (typeof item === 'string' ? item : item[locale.value as AppLocale])

/** "Whole milk 4 → 6", "Eggs +1, instead of Milk", "Bread removed, out of stock", "Day Wed → Fri". */
function detailText(detail: ChangeDetail, action: TimelineEntry['action']): string {
  if (detail.kind === 'quantity') return `${nameOf(detail.item)} ${format.quantity(detail.from)} → ${format.quantity(detail.to)}`
  if (detail.kind === 'added') {
    const added = `${nameOf(detail.item)} +${format.quantity(detail.quantity)}`
    return detail.instead ? `${added}${t('order.summary.separator')}${t('order.timeline.instead', { name: nameOf(detail.instead) })}` : added
  }
  if (detail.kind === 'removed') {
    const removed = t('order.timeline.removed', { name: nameOf(detail.item) })
    return detail.reason ? `${removed}${t('order.summary.separator')}${removalReasonLabel(t, detail.reason)}` : removed
  }
  if (detail.kind === 'day') {
    const days = { from: format.day(detail.from), to: format.day(detail.to) }
    // Under "Day changed" the day needs no name of its own.
    return action === 'dayChanged' ? `${days.from} → ${days.to}` : t('order.timeline.day', days)
  }
  if (detail.kind === 'time') {
    const any = t('deliveryTime.any')
    return t('order.timeline.time', { from: detail.from ? shortText(detail.from) : any, to: detail.to ? shortText(detail.to) : any })
  }
  if (detail.kind === 'reason') return t('order.timeline.reason', { reason: detail.text })
  if (detail.kind === 'scheduled') return t('order.timeline.scheduled', { favorite: detail.favorite, by: detail.setBy })
  if (detail.kind === 'price') {
    const price = (cents: number | null) => (cents === null ? '—' : format.money(cents))
    return `${nameOf(detail.item)} ${price(detail.from)} → ${price(detail.to)}`
  }
  return t('order.timeline.note')
}
</script>

<template>
  <section :aria-label="t('order.timeline.label')" class="text-sm">
    <div v-for="group in days" :key="group.day" class="not-first:mt-3">
      <h3 class="mb-1.5 text-xs font-semibold text-muted">{{ group.day }}</h3>
      <ol>
        <li v-for="(entry, index) in group.entries" :key="`${entry.action}-${entry.at}`" class="relative grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3 pb-3 last:pb-0">
          <!-- The line from this event to the next one under the same day. -->
          <span v-if="index < group.entries.length - 1" class="absolute top-7 bottom-1 left-3 w-px -translate-x-1/2 bg-line-strong" aria-hidden="true" />
          <span class="flex size-6 items-center justify-center rounded-lg hc:outline-1 hc:outline-current" :class="marks[entry.action].tone" aria-hidden="true">
            <AppIcon :name="marks[entry.action].icon" :size="14" />
          </span>
          <div class="min-w-0 pt-0.5">
            <p class="flex items-baseline justify-between gap-3">
              <span class="font-medium [overflow-wrap:anywhere] hc:font-semibold">{{ what(entry) }}</span>
              <time :datetime="entry.at" class="tabular shrink-0 text-xs whitespace-nowrap text-muted">{{ entry.time }}</time>
            </p>
            <p class="text-xs text-muted [overflow-wrap:anywhere]">{{ byWhom(entry) }}</p>
            <!-- An invoice step names its invoice, and opens it where the app keeps invoices. -->
            <p v-if="entry.invoice" class="flex flex-wrap items-center gap-x-2">
              <button
                v-if="openInvoice"
                type="button"
                class="pressable -mx-1 inline-flex min-h-11 items-center rounded-lg px-1 font-semibold text-brand-text underline underline-offset-2 active:bg-tap"
                @click="open(entry.invoice)"
              >
                {{ invoiceName(entry.invoice) }}
              </button>
              <span v-else class="font-semibold">{{ invoiceName(entry.invoice) }}</span>
              <span v-if="entry.invoice.replaces" class="text-xs text-muted">{{ t('order.timeline.replaces', { number: entry.invoice.replaces }) }}</span>
              <span v-if="unopened === entry.invoice.id" class="text-xs font-semibold text-problem" role="alert">{{ t('order.timeline.invoiceUnopened') }}</span>
            </p>
            <!-- A money step names its payment or memo, and opens it where the screen offers it. -->
            <MoneyStepDetail v-if="entry.money" :step="entry.money" :voided="entry.action === 'creditVoided'" />
            <ul v-if="entry.details?.length" class="mt-1 space-y-0.5">
              <li v-for="(detail, at) in entry.details" :key="at" class="[overflow-wrap:anywhere]">{{ detailText(detail, entry.action) }}</li>
            </ul>
          </div>
        </li>
      </ol>
    </div>
    <button v-if="tucked > 0" type="button" class="pressable -mx-1 mt-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-1 font-semibold text-secondary-text active:bg-tap" :aria-expanded="allSteps" @click="allSteps = !allSteps">
      {{ allSteps ? t('events.showFewer') : t('events.showAll', { n: tucked }) }}
      <AppIcon name="chevron-down" :size="16" class="transition-transform duration-150 motion-reduce:transition-none" :class="{ 'rotate-180': allSteps }" />
    </button>
  </section>
</template>
