<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { orderDifferences } from '@core/chefChanges'
import type { DeliveryTime } from '@core/delivery'
import type { Thousandths } from '@core/money'

import AppIcon from '@/shared/AppIcon.vue'
import { useDeliveryTime } from '@/shared/deliveryTime'
import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import type { OfficeOrder } from '../../model'

/** What the kitchen changed since it first sent the order: who, when, and each difference. Nothing when it never did. */
const props = defineProps<{ order: OfficeOrder }>()

const { t, locale } = useI18n()
const format = useFormat()
const { fullText } = useDeliveryTime()

function quantityText(from: Thousandths, to: Thousandths): string {
  if (from === 0) return t('office.chef.added', { quantity: format.quantity(to) })
  if (to === 0) return t('office.chef.removed', { quantity: format.quantity(from) })
  return t('office.chef.fromTo', { from: format.quantity(from), to: format.quantity(to) })
}

const timeText = (time: DeliveryTime | undefined) => (time ? fullText(time) : t('deliveryTime.any'))

// The note itself is shown above, with the order; here only what became of it.
function noteText(before: string): string {
  if (!props.order.note) return t('office.chef.noteRemoved')
  return before ? t('office.chef.noteChanged') : t('office.chef.noteAdded')
}

const rows = computed(() => {
  if (!props.order.chefChange) return []
  const { lines, requests, day, time, note } = orderDifferences(props.order.chefChange.before, props.order)
  return [
    ...(day ? [{ key: 'day', name: t('office.chef.day'), text: t('office.chef.fromTo', { from: format.day(day.from), to: format.day(day.to) }) }] : []),
    ...(time ? [{ key: 'time', name: t('deliveryTime.label'), text: t('office.chef.fromTo', { from: timeText(time.from), to: timeText(time.to) }) }] : []),
    ...lines.map(({ line, from, to }) => ({ key: `p-${line.productId}`, name: line.name[locale.value as AppLocale], text: quantityText(from, to) })),
    ...requests.map(({ request, from, to }) => ({ key: `r-${request.id}`, name: request.text, text: quantityText(from, to) })),
    ...(note ? [{ key: 'note', name: t('office.chef.note'), text: noteText(props.order.chefChange.before.note) }] : []),
  ]
})
</script>

<template>
  <section v-if="order.chefChange" class="mt-4 rounded-lg bg-well px-3 py-2.5 text-sm" role="note">
    <h3 class="flex items-start gap-2 font-bold">
      <AppIcon name="edit" :size="18" class="mt-0.5" />
      <span class="min-w-0 [overflow-wrap:anywhere]">
        {{ t('office.chef.title', { name: order.chefChange.by, time: format.dateTime(order.chefChange.at) }) }}
      </span>
    </h3>
    <dl class="mt-1.5 pl-6.5">
      <div v-for="row in rows" :key="row.key" class="flex flex-wrap justify-between gap-x-3 py-0.5">
        <dt class="min-w-0 [overflow-wrap:anywhere]">{{ row.name }}</dt>
        <dd class="tabular ml-auto min-w-0 text-right font-semibold [overflow-wrap:anywhere]">{{ row.text }}</dd>
      </div>
    </dl>
  </section>
</template>
