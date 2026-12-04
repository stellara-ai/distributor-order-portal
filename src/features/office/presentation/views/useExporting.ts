import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { OrderSearch } from '@core/orderSearch'
import { type ExportKind, useExport } from '../../data/queries'
import type { OfficeOrder } from '../../model'
import type { ExportTarget, ExportView } from '../../model/exports'
import type { InboxFilter } from '../components/inbox'

const views: Record<Exclude<InboxFilter, 'all'>, ExportView> = { ready: 'ready', needsLook: 'review', confirmed: 'invoiced' }

/**
 * Exporting what a view shows, on every view: All and the saved views export what their search
 * finds (up to 500, not only the page loaded); Ready, Review and Invoiced export the orders they
 * list, in their order. The orders as a spreadsheet, their invoices as one, or the invoices' PDFs.
 */
export function useExporting(today: () => string | undefined) {
  const { t } = useI18n()
  const exported = useExport()

  const busy = computed(() => (exported.isPending.value ? exported.variables.value?.kind : undefined))
  const failed = computed(() => exported.isError.value)
  /** Said when the last export found nothing to put in its file. */
  const nothing = computed(() => (exported.data.value === 0 ? (exported.variables.value?.kind === 'orders' ? t('find.exportNoOrders') : t('find.exportNone')) : undefined))

  function targetOf(filter: InboxFilter, search: OrderSearch, shown: readonly OfficeOrder[]): ExportTarget {
    return filter === 'all' ? { search } : { view: views[filter], references: shown.map((order) => order.reference) }
  }

  function run(kind: ExportKind, target: ExportTarget) {
    const day = today()
    if (exported.isPending.value || !day) return
    const invoices = {
      number: t('find.columns.number'), date: t('find.columns.date'), delivery: t('find.columns.delivery'), client: t('find.columns.client'),
      location: t('find.columns.location'), order: t('find.columns.order'), total: t('find.columns.total'), status: t('find.columns.status'),
      signed: t('find.columns.signed'), issued: t('find.columns.issued'), void: t('find.columns.void'), yes: t('find.columns.yes'), no: t('find.columns.no'),
    }
    const orders = {
      order: t('find.columns.order'), sent: t('find.columns.sent'), delivery: t('find.columns.delivery'), client: t('find.columns.client'),
      location: t('find.columns.location'), status: t('find.columns.status'), invoice: t('find.columns.number'), products: t('find.columns.products'),
      total: t('find.columns.total'), unpriced: t('find.columns.unpriced'), sentBy: t('find.columns.sentBy'),
      statuses: { sent: t('office.status.sent'), confirmed: t('office.status.confirmed'), delivered: t('office.status.delivered'), canceled: t('office.status.canceled') },
    }
    exported.mutate({ kind, target, today: day, words: { invoices, orders } })
  }

  return { busy, failed, nothing, targetOf, run, clear: () => exported.reset() }
}
