<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { summarizeSentOrder } from '@core/ordering'

import { useDeliveryTime } from '@/shared/deliveryTime'
import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import AppIcon from '@/shared/AppIcon.vue'
import { useDesk } from '@/shared/useDesk'
import InboxFilters from '../components/InboxFilters.vue'
import { filterOrders, hasChefNote, type InboxFilter, inboxFilters, isLate, orderNotes, sortOrders } from '../components/inbox'
import OfficeLayout from '../components/OfficeLayout.vue'
import OfficeStatusChip from '../components/OfficeStatusChip.vue'
import { useOffice } from './useOffice'

/**
 * All orders on a phone: the desk table folded into rows, with the same filters
 * and the same order of work. Tapping a row opens the order. A desk shows the table.
 */
const { t, locale } = useI18n()
const router = useRouter()
const route = useRoute()
const format = useFormat()
const { shortText } = useDeliveryTime()
const office = useOffice()
const desk = useDesk()

watch(desk, (wide) => wide && router.replace({ name: 'office-inbox' }), { immediate: true })

// Opens on All, or on the view a link names (the queue's "4 ready to confirm" opens Ready).
const filter = ref<InboxFilter>(inboxFilters.find((choice) => choice === route.query.view) ?? 'all')
const view = computed(() =>
  sortOrders(
    filterOrders(office.all.value, filter.value, office.today.value),
    { key: 'work', direction: 'asc' },
    locale.value as AppLocale,
    office.today.value,
  ),
)

/** Said beside "Confirm all": how many of the orders it takes have a note from the chef. */
const withNote = computed(() => view.value.filter(hasChefNote).length)

function notesText(reference: string): string {
  const order = office.all.value.find((item) => item.reference === reference)
  if (!order) return ''
  const notes = orderNotes(order)
  const parts: string[] = []
  if (notes.requests > 0) parts.push(t('office.notes.requests', notes.requests))
  if (notes.unpriced > 0) parts.push(t('office.notes.unpriced', notes.unpriced))
  return parts.join(' · ')
}
</script>

<template>
  <OfficeLayout :title="t('office.allOrders')" :back="{ name: 'office-inbox' }">
    <div class="px-4 pt-4 pb-2">
      <InboxFilters v-model="filter" :orders="office.all.value" :today="office.today.value" />
    </div>
    <p v-if="office.loading.value" class="py-10 text-center text-muted" role="status">{{ t('office.loading') }}</p>
    <div v-else-if="office.failed.value" class="py-10 text-center" role="alert">
      <p class="font-semibold">{{ t('order.loadFailed') }}</p>
      <button
        type="button"
        class="pressable mt-3 h-11 rounded-lg border border-line-strong px-5 font-semibold active:bg-well"
        @click="office.retry"
      >
        {{ t('order.retry') }}
      </button>
    </div>
    <p v-else-if="view.length === 0" class="px-4 py-10 text-center text-muted">{{ t('office.emptyFilter') }}</p>
    <ul v-else>
      <li v-for="order in view" :key="order.reference" class="border-b border-line">
        <RouterLink
          :to="{ name: 'office-order', params: { reference: order.reference } }"
          class="grid min-h-16 grid-cols-[minmax(0,1fr)_auto_1.25rem] items-center gap-x-3 px-4 py-3 hover:bg-well active:bg-well"
        >
          <span class="min-w-0">
            <span class="block leading-snug [overflow-wrap:anywhere]" :class="order.status === 'sent' ? 'font-bold' : 'font-semibold'">
              {{ order.location.name }}
            </span>
            <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ order.location.clientName }}</span>
            <!-- One date per row: when a delivered order arrived (the badge beside it says Delivered), otherwise the day it is due. -->
            <span
              class="tabular mt-0.5 block text-sm"
              :class="isLate(order, office.today.value) ? 'font-semibold text-problem' : ''"
            >
              <template v-if="order.status === 'delivered' && order.deliveredAt">
                {{ format.shortDateTime(order.deliveredAt) }}
              </template>
              <template v-else>
                {{ office.deliveryLabel(order.deliveryDate) }}<template v-if="order.deliveryTime">{{ t('order.summary.separator') }}{{ shortText(order.deliveryTime) }}</template><template v-if="isLate(order, office.today.value)">{{ t('order.summary.separator') }}{{ t('office.late') }}</template>
              </template>
            </span>
            <span v-if="order.chefChange && order.status === 'sent'" class="mt-0.5 block text-sm font-semibold">{{ t('office.notes.chefChanged') }}</span>
            <span v-if="hasChefNote(order)" class="mt-0.5 flex items-center gap-1 text-sm font-semibold">
              <AppIcon name="note" :size="16" class="shrink-0" />{{ t('office.notes.chefNote') }}
            </span>
            <span v-if="notesText(order.reference)" class="mt-0.5 block text-sm font-semibold text-waiting">
              {{ notesText(order.reference) }}
            </span>
          </span>
          <!-- Always two lines, total over status, so every row has the same shape; the notes say when a total is partial. -->
          <span class="flex flex-col items-end gap-1">
            <span class="tabular font-semibold">{{ format.money(summarizeSentOrder(order).total) }}</span>
            <OfficeStatusChip :status="order.status" />
          </span>
          <AppIcon name="chevron-right" :size="20" class="text-muted" />
        </RouterLink>
      </li>
    </ul>

    <!-- Under Ready, "Confirm all" comes after the last order: reaching it means passing every order it will confirm. -->
    <div v-if="filter === 'ready' && view.length > 1 && !office.loading.value && !office.failed.value" class="px-4 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
      <p v-if="withNote > 0" id="confirm-all-notes" class="mb-2 flex items-center justify-center gap-1.5 text-sm font-semibold">
        <AppIcon name="note" :size="16" class="shrink-0" />{{ t('office.withNote', withNote) }}
      </p>
      <button
        type="button"
        :aria-describedby="withNote > 0 ? 'confirm-all-notes' : undefined"
        class="pressable flex min-h-13 w-full items-center justify-center rounded-xl bg-brand px-5 text-lg font-bold text-on-brand active:bg-brand-press disabled:bg-well disabled:text-faint"
        :disabled="office.confirmingMany.value || !office.online.value"
        @click="office.confirmMany(view.map((order) => order.reference))"
      >
        {{ office.confirmingMany.value ? t('office.confirming') : t('office.confirmAll', view.length) }}
      </button>
    </div>
  </OfficeLayout>
</template>
