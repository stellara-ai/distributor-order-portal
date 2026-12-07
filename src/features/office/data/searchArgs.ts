import { daysOf, literal, type OrderSearch, type SearchHas } from '@core/orderSearch'
import type { IsoDate } from '@core/ordering'

const hasNames: Record<SearchHas, string> = { noPrice: 'no_price', request: 'request', note: 'note', changed: 'changed', needsLook: 'needs_look' }

/** What `search_orders` is asked for a search: every filter, the typed text matched literally, one page of it. */
export function searchArgs(business: string, search: OrderSearch, today: IsoDate, limit: number, offset: number) {
  const days = daysOf(search, today)
  return {
    p_business: business,
    p_words: search.words ? literal(search.words) : null,
    p_from: days.from ?? null,
    p_to: days.to ?? null,
    p_statuses: search.statuses.length > 0 ? search.statuses : null,
    p_client: search.clientId ?? null,
    p_location: search.locationId ?? null,
    p_route: search.routeId ?? null,
    p_sort: search.sort,
    p_descending: search.descending,
    p_limit: limit,
    p_offset: offset,
    p_date_of: search.dateOf ?? 'delivery',
    p_order: search.orderNumber ?? null,
    p_invoice: search.invoiceNumber ?? null,
    p_invoice_from: search.invoiceFrom ?? null,
    p_invoice_to: search.invoiceTo ?? null,
    p_total_min: search.totalMin ?? null,
    p_total_max: search.totalMax ?? null,
    p_product: search.product ? literal(search.product) : null,
    p_has: search.has && search.has.length > 0 ? search.has.map((item) => hasNames[item]) : null,
    p_sent_by: search.sentBy ? literal(search.sentBy) : null,
    p_payment: search.payment && search.payment.length > 0 ? search.payment : null,
  }
}
