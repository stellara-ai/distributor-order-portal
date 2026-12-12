import { customerView } from '../customerView'
import { historyFrom, historyRows, type HistoryRecord } from '../orderHistory'
import { api } from './client'

/**
 * An order's history as the signed-in person may read it: every step for the office, the location's own where it shows
 * changes, none otherwise. The office seeing as a customer reads it as that customer does (owner, 2026-12-12).
 */
export async function readOrderHistory(locationId: string, reference: string): Promise<HistoryRecord[]> {
  const asked = { p_location: locationId, p_reference: reference }
  const { data, error } = await (customerView() ? api().rpc('customer_order_history', asked) : api().rpc('order_history', asked))
  if (error) throw new Error(`Reading the order's history failed: ${error.code}`)
  return historyFrom(historyRows.parse(data))
}
