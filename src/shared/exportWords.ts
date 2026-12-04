import { useI18n } from 'vue-i18n'

import type { ExportHeadings, OrderHeadings } from '@core/invoiceExport'

/**
 * The exports' column headings and words in the person's language, the same for the office and a
 * customer; only the status words differ, each side saying them as its own screens do.
 */
export function useExportWords() {
  const { t } = useI18n()
  return (side: 'office' | 'customer'): { invoices: ExportHeadings; orders: OrderHeadings } => ({
    invoices: {
      number: t('find.columns.number'), date: t('find.columns.date'), delivery: t('find.columns.delivery'), client: t('find.columns.client'),
      location: t('find.columns.location'), order: t('find.columns.order'), total: t('find.columns.total'), status: t('find.columns.status'),
      signed: t('find.columns.signed'), issued: t('find.columns.issued'), void: t('find.columns.void'), yes: t('find.columns.yes'), no: t('find.columns.no'),
    },
    orders: {
      order: t('find.columns.order'), sent: t('find.columns.sent'), delivery: t('find.columns.delivery'), client: t('find.columns.client'),
      location: t('find.columns.location'), status: t('find.columns.status'), invoice: t('find.columns.number'), products: t('find.columns.products'),
      total: t('find.columns.total'), unpriced: t('find.columns.unpriced'), sentBy: t('find.columns.sentBy'),
      statuses:
        side === 'office'
          ? { sent: t('office.status.sent'), confirmed: t('office.status.confirmed'), delivered: t('office.status.delivered'), canceled: t('office.status.canceled') }
          : { sent: t('order.status.sent'), confirmed: t('order.status.confirmed'), delivered: t('order.status.delivered'), canceled: t('order.status.canceled') },
    },
  })
}
