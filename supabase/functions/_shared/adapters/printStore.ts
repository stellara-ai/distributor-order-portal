/** Printing in Supabase: read with the person's own rights, recorded with the server's key. */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { onBrandColor } from '../core/contrast.ts'
import { invoiceColumns, invoiceDocument, invoiceRow } from '../core/invoiceRows.ts'
import { RefusedError } from '../core/orderInput.ts'
import type { PrintStore } from '../use-cases/printInvoice.ts'
import { rowsOf } from './orderTables.ts'

const BUCKET = 'invoices'
/** Long enough for the email provider to fetch it. */
const LINK_SECONDS = 900
const UNIQUE_VIOLATION = '23505'

const color = z.string().optional().catch(undefined)
const officeRows = z.array(
  z.object({
    id: z.string(),
    businesses: z.object({
      id: z.string(),
      name: z.string(),
      address: z.array(z.string()),
      email: z.string(),
      phone: z.string(),
      branding: z.object({ primary: color, onPrimary: color, primaryText: color }),
    }),
  }),
)
const jobRow = z.object({ status: z.enum(['waiting', 'sending', 'sent', 'failed']), attempts: z.number(), invoice_id: z.string(), printer_id: z.string() })

export function createPrintStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): PrintStore {
  /** The person's first office, as the screens open it, until each business has its own address. */
  async function office() {
    const result = await asPerson
      .from('memberships')
      .select('id, businesses (id, name, address, email, phone, branding)')
      .eq('user_id', userId)
      .is('client_id', null)
      .is('removed_at', null)
      .order('created_at')
      .limit(1)
    const [place] = rowsOf('the office', officeRows, result)
    if (!place) throw new RefusedError('not_allowed')
    return { membershipId: place.id, business: place.businesses }
  }

  return {
    async invoice(reference) {
      const { business } = await office()
      const [found, settings] = await Promise.all([
        asPerson.from('invoices').select(invoiceColumns).eq('business_id', business.id).eq('orders.reference', reference).eq('status', 'issued').maybeSingle(),
        asPerson.from('business_settings').select('invoice_options').eq('business_id', business.id).single(),
      ])
      const row = rowsOf('the invoice', invoiceRow.nullable(), found)
      if (!row) return undefined
      const { invoice_options: options } = rowsOf('the invoice settings', z.object({ invoice_options: z.unknown() }), settings)
      const { name, address, email, phone, branding } = business
      const issuer = {
        name,
        address,
        email,
        phone,
        ...(branding.primary ? { primaryColor: branding.primary } : {}),
        ...withValue('onPrimaryColor', branding.onPrimary ?? onBrandColor(branding.primary, branding.primaryText)),
      }
      return { id: row.id, businessId: business.id, locationId: row.location_id, revision: row.revision, document: invoiceDocument(row, issuer, options) }
    },
    async printer(printerId) {
      const { business } = await office()
      const result = await asPerson.from('printers').select('email').eq('id', printerId).eq('business_id', business.id).eq('active', true).maybeSingle()
      return rowsOf('the printer', z.object({ email: z.string() }).nullable(), result)?.email
    },
    async start(invoice, printerId, submitKey) {
      const { membershipId, business } = await office()
      const made = await asServer.from('print_jobs').insert({
        business_id: business.id,
        invoice_id: invoice.id,
        printer_id: printerId,
        revision: invoice.revision,
        requested_by: membershipId,
        submit_key: submitKey,
        status: 'sending',
        attempts: 1,
      })
      if (!made.error) {
        const { error } = await asServer.from('audit_log').insert({
          business_id: business.id,
          membership_id: membershipId,
          via,
          action: 'print_invoice',
          entity: 'invoice',
          entity_id: invoice.id,
          details: { number: invoice.document.number, printer_id: printerId },
        })
        if (error) throw new Error(`Recording the print failed: ${error.code}`)
        return 'started'
      }
      if (made.error.code !== UNIQUE_VIOLATION) throw new Error(`Recording the print failed: ${made.error.code}`)
      const result = await asServer.from('print_jobs').select('status, attempts, invoice_id, printer_id').eq('submit_key', submitKey).eq('business_id', business.id).maybeSingle()
      const job = rowsOf('the print', jobRow.nullable(), result)
      if (!job || job.invoice_id !== invoice.id || job.printer_id !== printerId) throw new RefusedError('invalid')
      if (job.status !== 'failed') return job.status === 'sent' ? 'sent' : 'sending'
      // Of two tries at once, one finds it already taken.
      const taken = await asServer
        .from('print_jobs')
        .update({ status: 'sending', attempts: job.attempts + 1, error: null })
        .eq('submit_key', submitKey)
        .eq('status', 'failed')
        .select('id')
      return rowsOf('the print', z.array(z.object({ id: z.string() })), taken).length > 0 ? 'started' : 'sending'
    },
    async finish(submitKey, problem) {
      const outcome = problem === undefined ? { status: 'sent', sent_at: new Date().toISOString() } : { status: 'failed', error: problem.slice(0, 500) }
      const { error } = await asServer.from('print_jobs').update(outcome).eq('submit_key', submitKey).eq('status', 'sending')
      if (error) throw new Error(`Recording the print failed: ${error.code}`)
    },
    async link(invoice, fileName, pdf) {
      const { business } = await office()
      // Apart from the one kept when it was issued, which is never replaced.
      const path = `${business.id}/${invoice.locationId}/${invoice.id}/print/${fileName}`
      const files = asServer.storage.from(BUCKET)
      const kept = await files.upload(path, pdf, { contentType: 'application/pdf', upsert: true })
      if (kept.error) throw new Error('Keeping the invoice PDF failed')
      const { data, error } = await files.createSignedUrl(path, LINK_SECONDS)
      if (error) throw new Error('Linking to the invoice PDF failed')
      return data.signedUrl
    },
  }
}

/** A field only when it has a value. */
function withValue<K extends string>(key: K, value: string | undefined): Partial<Record<K, string>> {
  return value ? ({ [key]: value } as Record<K, string>) : {}
}
