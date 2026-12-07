/**
 * The office's orders in Supabase. Read with the person's own rights; saved with the server's
 * key, always for that person, whose place in the office the database checks again.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { keptActionReasons, otherRulesOf } from '../core/actionReasons.ts'
import { RefusedError } from '../core/orderInput.ts'
import type { Weekday } from '../core/ordering.ts'
import type { OfficeOrderStore } from '../use-cases/officeOrders.ts'
import { itemsOf, readOrder, readProducts, rowsOf, savedBy } from './orderTables.ts'

const weekday = z.custom<Weekday>((day) => Number.isInteger(day) && Number(day) >= 0 && Number(day) <= 6)
/** The business's settings row, one to one; unreadable, the app's rules. */
const settingsRow = z
  .union([z.object({ reasons: keptActionReasons }), z.array(z.object({ reasons: keptActionReasons })).transform((rows) => rows[0] ?? null)])
  .nullable()
  .catch(null)
const placeRows = z.array(
  z.object({
    business_id: z.string(),
    businesses: z.object({ time_zone: z.string(), delivery_weekdays: z.array(weekday), default_document_language: z.string(), business_settings: settingsRow }),
  }),
)
const listRow = z.object({ price_list_id: z.string().nullable(), clients: z.object({ price_list_id: z.string().nullable() }) })

export function createOfficeOrderStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): OfficeOrderStore {
  /** The person's first office, as the screens open it, until each business has its own address. */
  async function office() {
    const result = await asPerson
      .from('memberships')
      .select('business_id, businesses (time_zone, delivery_weekdays, default_document_language, business_settings (reasons))')
      .eq('user_id', userId)
      .is('client_id', null)
      .is('removed_at', null)
      .order('created_at')
      .limit(1)
    const [place] = rowsOf('the office', placeRows, result)
    if (!place) throw new RefusedError('not_allowed')
    return place
  }
  const person = async () => ({ p_user: userId, p_via: via, p_business: (await office()).business_id })

  return {
    async business() {
      const { time_zone: timeZone, delivery_weekdays: deliveryWeekdays, default_document_language: language, business_settings: settings } = (await office()).businesses
      return {
        today: new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date()),
        deliveryWeekdays,
        otherRules: otherRulesOf(settings?.reasons ?? {}),
        language: language === 'es' ? 'es' : 'en',
      }
    },
    order: async (reference) => readOrder(asPerson, { business_id: (await office()).business_id, reference }),
    async product(locationId, productId) {
      const { business_id: businessId } = await office()
      const result = await asPerson.from('locations').select('price_list_id, clients (price_list_id)').eq('id', locationId).eq('business_id', businessId).maybeSingle()
      const location = rowsOf('the location', listRow.nullable(), result)
      if (!location) return undefined
      const [product] = await readProducts(asPerson, businessId, location.price_list_id ?? location.clients.price_list_id, [productId])
      return product
    },
    async save({ action, seen, order, price }) {
      const answer = await asServer.rpc('save_office_order', {
        ...(await person()),
        p_action: action,
        p_reference: seen.reference,
        p_seen_revision: seen.revision,
        p_order: {
          seen_status: seen.status,
          delivery_date: order.deliveryDate,
          moved_from: order.moved?.from ?? null,
          moved_at: order.moved?.at ?? null,
          cancel_request: order.cancelRequest ?? null,
          cancel_reason: order.cancelReason ?? null,
          items: itemsOf(order),
        },
        p_price: price ? { product_id: price.productId, price_cents: price.unitPrice } : null,
      })
      savedBy('Saving the order', answer)
    },
    async confirm(reference, revision) {
      savedBy('Invoicing the order', await asServer.rpc('confirm_order', { ...(await person()), p_reference: reference, p_seen_revision: revision }))
    },
    async undo(reference, confirmedAt) {
      savedBy('Undoing', await asServer.rpc('undo_confirm', { ...(await person()), p_reference: reference, p_confirmed_at: confirmedAt ?? null }))
    },
    async correct(reference, revision, reason, method, cancel) {
      const args = { ...(await person()), p_reference: reference, p_seen_revision: revision, p_reason: reason, p_method: method ?? null, ...(cancel ? { p_cancel: true } : {}) }
      savedBy('Correcting the invoice', await asServer.rpc('correct_invoice', args))
    },
    async saveDeliveryTimes(setting) {
      savedBy('Saving the delivery times', await asServer.rpc('save_delivery_times', { ...(await person()), p_setting: setting }))
    },
    async handleLook(reference) {
      savedBy('Marking it handled', await asServer.rpc('handle_look', { ...(await person()), p_reference: reference }))
    },
  }
}
