import { historyFrom, historyRows, type HistoryRecord } from '../orderHistory'
import { api } from './client'

/** An order's history as the signed-in person may read it: every step for the office, the location's own where it shows changes, none otherwise. */
export async function readOrderHistory(locationId: string, reference: string): Promise<HistoryRecord[]> {
  const { data, error } = await api().rpc('order_history', { p_location: locationId, p_reference: reference })
  if (error) throw new Error(`Reading the order's history failed: ${error.code}`)
  return historyFrom(historyRows.parse(data))
}
