/**
 * A client's and its locations' own settings in Supabase: read with the office person's own
 * rights, saved with the server's key for that person, whose permission the database checks again.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { businessFeatures, keptFeatures } from '../core/customerFeatures.ts'
import { RefusedError } from '../core/orderInput.ts'
import { isTerms, paymentSettingsOf, statementGroupings } from '../core/payments.ts'
import { arrivals, keptReasons, signingRules } from '../core/signing.ts'
import type { ClientSettingsStore } from '../use-cases/clientSettings.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const placeRows = z.array(z.object({ business_id: z.string() }))
const signing = z.object({ arrival: z.enum(arrivals).optional(), reasons: keptReasons.optional(), checkItems: z.boolean().optional(), problemTypes: z.boolean().optional() }).catch({})
const choices = signing.transform(({ arrival, reasons, checkItems }) => ({ ...(arrival ? { arrival } : {}), ...(reasons ? { reasons } : {}), ...(checkItems === undefined ? {} : { checkItems }) }))
const kept = z.record(z.string(), z.unknown()).catch({})
const businessRow = z.object({
  client_signing: z.boolean(),
  signing,
  business_settings: z.union([z.object({ payments: kept, customer_features: kept }), z.array(z.object({ payments: kept, customer_features: kept })).transform((rows) => rows[0] ?? null)]).nullable(),
})
const isGrouping = (value: unknown): value is (typeof statementGroupings)[number] => (statementGroupings as readonly unknown[]).includes(value)
/** The business's payment settings a client may answer for itself, each its default when not kept. */
function paymentDefaultsOf(saved: Record<string, unknown>) {
  const statements = typeof saved.statements === 'object' && saved.statements !== null ? (saved.statements as Record<string, unknown>) : {}
  return {
    terms: paymentSettingsOf(saved).terms,
    grouping: isGrouping(statements.grouping) ? statements.grouping : 'client',
    receipts: typeof saved.receipts === 'boolean' ? saved.receipts : true,
    customersSee: typeof saved.customersSee === 'boolean' ? saved.customersSee : false,
  }
}
/** A client's own, as kept: only what is a valid answer. */
function ownPaymentsOf(saved: Record<string, unknown>) {
  return {
    ...(isTerms(saved.terms) ? { terms: saved.terms } : {}),
    ...(isGrouping(saved.grouping) ? { grouping: saved.grouping } : {}),
    ...(typeof saved.receipts === 'boolean' ? { receipts: saved.receipts } : {}),
    ...(typeof saved.customersSee === 'boolean' ? { customersSee: saved.customersSee } : {}),
  }
}
const clientRow = z.object({ client_signing: z.boolean().nullable(), signing: choices }).nullable()
const locationRows = z.array(z.object({ id: z.string(), signing: choices }))

export function createClientSettingsStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): ClientSettingsStore {
  async function business(): Promise<string> {
    const result = await asPerson.from('memberships').select('business_id').eq('user_id', userId).is('client_id', null).is('removed_at', null).order('created_at').limit(1)
    const [place] = rowsOf('the office', placeRows, result)
    if (!place) throw new RefusedError('not_allowed')
    return place.business_id
  }
  const who = async () => ({ p_user: userId, p_via: via, p_business: await business() })

  return {
    async settings(clientId) {
      const id = await business()
      const found = rowsOf('the client', clientRow, await asPerson.from('clients').select('client_signing, signing').eq('business_id', id).eq('id', clientId).maybeSingle())
      if (!found) return undefined
      const [place, locations, ownPayments] = await Promise.all([
        asPerson.from('businesses').select('client_signing, signing, business_settings (payments, customer_features)').eq('id', id).single(),
        asPerson.from('locations').select('id, signing').eq('client_id', clientId).order('name'),
        asPerson.from('client_settings').select('payments, customer_features').eq('client_id', clientId).maybeSingle(),
      ])
      const clientPayments = rowsOf('the client’s payment settings', z.object({ payments: kept, customer_features: kept }).nullable(), ownPayments)
      const own = rowsOf('the locations', locationRows, locations)
      const usual = rowsOf('the business', businessRow, place)
      return {
        defaults: { clientSigns: usual.client_signing, signing: signingRules(usual.signing), payments: paymentDefaultsOf(usual.business_settings?.payments ?? {}), features: businessFeatures(keptFeatures(usual.business_settings?.customer_features)) },
        client: { clientSigns: found.client_signing, signing: found.signing, payments: ownPaymentsOf(clientPayments?.payments ?? {}), features: keptFeatures(clientPayments?.customer_features) },
        locations: own.map((location) => ({ id: location.id, signing: location.signing })),
      }
    },
    async saveClient(clientId, clientSigns) {
      savedBy('Saving the client’s settings', await asServer.rpc('save_client_settings', { ...(await who()), p_client: clientId, p_client_signs: clientSigns }))
    },
    async savePayments(clientId, own) {
      savedBy('Saving the client’s payment settings', await asServer.rpc('save_client_payments', { ...(await who()), p_client: clientId, p_payments: own }))
    },
    async saveFeatures(clientId, own) {
      savedBy('Saving what the client’s people may use', await asServer.rpc('save_client_features', { ...(await who()), p_client: clientId, p_features: own }))
    },
    async saveSigning(clientId, locationId, own) {
      savedBy('Saving how invoices are signed', await asServer.rpc('save_signing_choices', { ...(await who()), p_client: clientId, p_location: locationId, p_signing: own }))
    },
  }
}
