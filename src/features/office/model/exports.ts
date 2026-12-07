import type { OrderSearch } from '@core/orderSearch'

/** The built-in views an export can be named after. */
export type ExportView = 'ready' | 'review' | 'invoiced' | 'unpaid'

/**
 * What an export takes: the orders a search finds (All and the saved views, up to 500), or the
 * orders a built-in view shows, which the screen already has, in its order.
 */
export type ExportTarget = { search: OrderSearch } | { view: ExportView; references: readonly string[] }
