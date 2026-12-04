import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { exportName, viewExportName } from '@core/invoiceExport'
import type { IsoDate } from '@core/ordering'
import { daysOf, type OrderSearch } from '@core/orderSearch'
import { useExportWords } from '@/shared/exportWords'
import { useCustomerExport } from '../../data/queries'
import type { CustomerExportKind } from '../../data/customerExport'
import type { Location, PastOrder } from '../../model'

/**
 * A customer's export of what their orders screen shows at one location: the tab's orders, or what
 * their filters find. The file is named by the filter's days, or by the tab.
 */
interface Shown {
  orders: readonly PastOrder[]
  location: Location | undefined
  today: IsoDate | undefined
  /** What the filters ask; absent while a tab is shown. */
  search: OrderSearch | undefined
  tab: 'upcoming' | 'past'
}

export function useCustomerExporting(shownNow: () => Shown) {
  const { t } = useI18n()
  const exported = useCustomerExport()
  const wordsFor = useExportWords()

  const busy = computed(() => (exported.isPending.value ? exported.variables.value?.kind : undefined))
  const failed = computed(() => exported.isError.value)
  const nothing = computed(() => (exported.data.value === 0 ? (exported.variables.value?.kind === 'orders' ? t('find.exportNoOrders') : t('find.exportNone')) : undefined))

  function run(kind: CustomerExportKind) {
    const shown = shownNow()
    const { location, today, search } = shown
    if (exported.isPending.value || !location || !today) return
    const name = (what: 'orders' | 'invoices') => {
      if (!search) return viewExportName(shown.tab, today, what)
      const days = daysOf(search, today)
      return exportName(days.from, days.to, today, what)
    }
    exported.mutate({ kind, orders: shown.orders, location, name, words: wordsFor('customer') })
  }

  return { busy, failed, nothing, run, clear: () => exported.reset() }
}
