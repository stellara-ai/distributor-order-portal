<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { type IsoDate, summarizeSentOrder } from '@core/ordering'
import { useDeliveryTime } from '@/shared/deliveryTime'
import { useFormat } from '@/shared/format'
import { vListKeys } from '@/shared/listKeys'
import type { OfficeOrder } from '../../model'
import { isLate, isSettled, listFlags } from './inbox'
import OrderFlags from './OrderFlags.vue'
import PaymentStatus from './PaymentStatus.vue'

/**
 * Orders as a ruled list, two lines each, so a phone shows about eight: the location and its total,
 * then the number and its invoice's with where it stands with money (unless hidden, as in Ready), the client (unless the list is one client's) and always the delivery day, with
 * the flags. The same on the office's list and in its search. The row last opened looks chosen.
 */
defineProps<{
  orders: readonly OfficeOrder[]
  today: IsoDate | undefined
  /** "Today", "Tomorrow", or the date. */
  deliveryLabel: (date: IsoDate) => string
  href: (reference: string) => string
  chosen?: string
  /** The list is one client's: its name is not repeated on every row. */
  oneClient?: boolean
  /** Ready, where no invoice is issued yet, leaves the invoice number out. */
  hideInvoice?: boolean
}>()
const emit = defineEmits<{ open: [reference: string] }>()
const { t } = useI18n()
const format = useFormat()
const { shortText } = useDeliveryTime()
</script>

<template>
  <ul v-list-keys class="ui-card divide-y divide-line overflow-hidden rounded-lg">
    <li v-for="order in orders" :key="order.reference">
      <a
        :href="href(order.reference)"
        :data-reference="order.reference"
        :class="order.reference === chosen ? 'ui-chosen' : 'hover:bg-well'"
        class="ui-row pressable grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 px-3 py-2.5 active:bg-tap"
        @click.exact.prevent="emit('open', order.reference)"
      >
        <span class="min-w-0 leading-snug [overflow-wrap:anywhere]" :class="order.status === 'sent' ? 'font-strong' : 'font-semibold'">{{ order.location.name }}</span>
        <!-- A canceled order's total is not money coming in. -->
        <span class="tabular text-right" :class="order.status === 'canceled' ? 'text-muted line-through' : 'font-figure'">{{ format.money(summarizeSentOrder(order).total) }}</span>
        <span class="col-span-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span class="tabular min-w-0 [overflow-wrap:anywhere]" :class="isLate(order, today) ? 'text-problem' : 'text-muted'">
            <span class="font-strong text-ink">{{ order.reference }}</span><template v-if="!hideInvoice && order.invoiceNumber">{{ t('order.summary.separator') }}<!-- As the order's number: the word quiet, the number the thing to read. --><i18n-t keypath="office.invoiceShort" tag="span" scope="global"><template #number><span class="font-strong text-ink">{{ order.invoiceNumber }}</span></template></i18n-t></template><template v-if="!oneClient">{{ t('order.summary.separator') }}{{ order.location.clientName }}</template>{{ t('order.summary.separator') }}{{ deliveryLabel(order.deliveryDate) }}<template v-if="order.deliveryTime">{{ t('order.summary.separator') }}{{ shortText(order.deliveryTime) }}</template>
          </span>
          <OrderFlags :flags="listFlags(order, today, !hideInvoice)" :settled="isSettled(order)" note-icon />
          <PaymentStatus v-if="!hideInvoice && order.payment" :payment="order.payment" short />
        </span>
      </a>
    </li>
  </ul>
</template>
