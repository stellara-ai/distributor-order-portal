/** Signed invoices in Supabase: read with the person's own rights, kept with the server's key. */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { onBrandColor } from '../core/contrast.ts'
import { invoiceFileName } from '../core/invoiceFileName.ts'
import type { InvoiceImage } from '../core/invoicePdf.ts'
import { invoiceColumns, invoiceDocument, invoiceRow } from '../core/invoiceRows.ts'
import { outcomes } from '../core/signing.ts'
import { deliveryNote, type DeliveryStore } from '../use-cases/recordDelivery.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const PROOFS = 'delivery-proofs'
const INVOICES = 'invoices'

const color = z.string().optional().catch(undefined)
const business = z.object({
  name: z.string(),
  address: z.array(z.string()),
  email: z.string(),
  phone: z.string(),
  time_zone: z.string(),
  branding: z.object({ primary: color, onPrimary: color, primaryText: color }),
  business_settings: z.object({ invoice_options: z.unknown() }),
})
const recorded = z.object({
  business_id: z.string(),
  location_id: z.string(),
  invoice_id: z.string(),
  outcome: z.enum(outcomes),
  signer_name: z.string().nullable(),
  signature_path: z.string().nullable(),
  signed_at: z.string(),
  signed_pdf_path: z.string().nullable(),
  by_client: z.boolean(),
  reason: z.string().nullable(),
  comment: z.string().nullable(),
})

export function createDeliveryStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): DeliveryStore {
  const proofs = () => asServer.storage.from(PROOFS)

  async function signatureOf(path: string): Promise<InvoiceImage> {
    const { data, error } = await proofs().download(path)
    if (error) throw new Error('Reading the signature failed')
    return { bytes: new Uint8Array(await data.arrayBuffer()), type: path.endsWith('.png') ? 'png' : 'jpg' }
  }

  return {
    async folder(locationId, reference) {
      const result = await asPerson.from('orders').select('id, business_id').eq('location_id', locationId).eq('reference', reference).maybeSingle()
      const order = rowsOf('the order', z.object({ id: z.string(), business_id: z.string() }).nullable(), result)
      return order ? `${order.business_id}/${locationId}/${order.id}` : undefined
    },
    async clientName(locationId) {
      const place = rowsOf('the location', z.object({ client_id: z.string() }).nullable(), await asPerson.from('locations').select('client_id').eq('id', locationId).maybeSingle())
      if (!place) return undefined
      const result = await asPerson.from('memberships').select('name').eq('user_id', userId).eq('client_id', place.client_id).is('removed_at', null).maybeSingle()
      return rowsOf('the membership', z.object({ name: z.string() }).nullable(), result)?.name
    },
    async keepImage(path, { bytes, type }) {
      // The same save again keeps the same image.
      const { error } = await proofs().upload(path, bytes, { contentType: type === 'png' ? 'image/png' : 'image/jpeg', upsert: true })
      if (error) throw new Error('Keeping the signature failed')
    },
    async removeImages(paths) {
      if (paths.length === 0) return
      const { error } = await proofs().remove(paths)
      if (error) console.error('signing: an image that was refused could not be removed')
    },
    async save(save) {
      const answer = await asServer.rpc('record_delivery', {
        p_user: userId,
        p_via: via,
        p_reference: save.reference,
        p_location: save.locationId,
        p_submit_key: save.submitKey,
        p_delivery: {
          outcome: save.outcome,
          check_mode: save.checkMode ?? null,
          signer_contact_id: save.signerContactId ?? null,
          signer_name: save.signerName ?? null,
          signer_email: save.signerEmail ?? null,
          signature_path: save.signaturePath ?? null,
          photo_path: save.photoPath ?? null,
          use_early: save.useEarly,
          signed_at: save.signedAt,
          reason: save.reason ?? null,
          comment: save.comment || null,
          items: save.items.map((item) => ({ invoice_item_id: item.invoiceItemId, problem: item.problem, delivered_quantity: item.deliveredQuantity, reason: item.reason })),
        },
      })
      return z.string().parse(savedBy('Recording the delivery', answer))
    },
    async toDraw(deliveryId) {
      const row = rowsOf(
        'the delivery',
        recorded,
        await asServer.from('deliveries').select('business_id, location_id, invoice_id, outcome, signer_name, signature_path, signed_at, signed_pdf_path, by_client, reason, comment').eq('id', deliveryId).single(),
      )
      if (row.signed_pdf_path) return undefined
      const [invoice, owner, signature, lines] = await Promise.all([
        asServer.from('invoices').select(invoiceColumns).eq('id', row.invoice_id).single(),
        asServer.from('businesses').select('name, address, email, phone, time_zone, branding, business_settings (invoice_options)').eq('id', row.business_id).single(),
        row.signature_path ? signatureOf(row.signature_path) : undefined,
        row.outcome === 'exceptions' ? asServer.from('delivery_items').select('problem').eq('delivery_id', deliveryId).limit(1) : undefined,
      ])
      const unticked = lines ? rowsOf('what was not ticked', z.array(z.object({ problem: z.string() })), lines).some(({ problem }) => problem === 'unticked') : false
      const { name, address, email, phone, time_zone: timeZone, branding, business_settings: settings } = rowsOf('the business', business, owner)
      const issuer = { name, address, email, phone, ...(branding.primary ? { primaryColor: branding.primary } : {}), ...withValue('onPrimaryColor', branding.onPrimary ?? onBrandColor(branding.primary, branding.primaryText)) }
      const drawn = invoiceDocument(rowsOf('the invoice', invoiceRow, invoice), issuer, settings.invoice_options)
      const note = deliveryNote({ outcome: row.outcome, byClient: row.by_client, number: drawn.number, ...(row.reason ? { reason: row.reason } : {}), unticked })
      const document = {
        ...drawn,
        delivery: {
          date: new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(row.signed_at)),
          ...(row.signer_name ? { signerName: row.signer_name } : {}),
          ...(signature ? { signature } : {}),
          ...(row.outcome === 'signed_on_paper' ? { signedOnPaper: true } : {}),
          ...(row.outcome === 'signed_early' ? { early: true } : {}),
          ...(note ? { note } : {}),
          ...(row.comment ? { comment: row.comment } : {}),
        },
      }
      // One arrival and one early signature to an order, each with a name of its own.
      return { path: `${row.business_id}/${row.location_id}/${row.invoice_id}/${invoiceFileName(document)}`, document }
    },
    async keepSigned(deliveryId, path, pdf) {
      const kept = await asServer.storage.from(INVOICES).upload(path, pdf, { contentType: 'application/pdf', upsert: true })
      if (kept.error) throw new Error('Keeping the signed invoice failed')
      const { error } = await asServer.from('deliveries').update({ signed_pdf_path: path }).eq('id', deliveryId)
      if (error) throw new Error(`Recording the signed invoice failed: ${error.code}`)
    },
  }
}

/** A field only when it has a value. */
function withValue<K extends string>(key: K, value: string | undefined): Partial<Record<K, string>> {
  return value ? ({ [key]: value } as Record<K, string>) : {}
}
