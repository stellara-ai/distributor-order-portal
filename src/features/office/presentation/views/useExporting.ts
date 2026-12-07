import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { OrderSearch } from '@core/orderSearch'
import { useExportWords } from '@/shared/exportWords'
import { type ExportKind, useExport } from '../../data/queries'
import type { OfficeOrder } from '../../model'
import type { ExportTarget, ExportView } from '../../model/exports'
import type { InboxFilter } from '../components/inbox'

const views: Record<Exclude<InboxFilter, 'all'>, ExportView> = { ready: 'ready', needsLook: 'review', confirmed: 'invoiced', unpaid: 'unpaid' }

/**
 * Exporting what a view shows, on every view: All and the saved views export what their search
 * finds (up to 500, not only the page loaded); Ready, Review, Invoiced and Unpaid export the orders they
 * list, in their order. The orders as a spreadsheet, their invoices as one, or the invoices' PDFs.
 */
export function useExporting(today: () => string | undefined) {
  const { t } = useI18n()
  const exported = useExport()
  const wordsFor = useExportWords()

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
    exported.mutate({ kind, target, today: day, words: wordsFor('office') })
  }

  return { busy, failed, nothing, targetOf, run, clear: () => exported.reset() }
}
