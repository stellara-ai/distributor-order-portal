/** The invoice worker's database, with the server's key: no person is signed in. */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { onBrandColor } from '../core/contrast.ts'
import { invoiceFileName } from '../core/invoiceFileName.ts'
import { invoiceColumns, invoiceDocument, invoiceRow } from '../core/invoiceRows.ts'
import type { WorkerStore } from '../use-cases/invoiceWorker.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const BUCKET = 'invoices'
/** Long enough for the email provider to fetch it. */
const LINK_SECONDS = 900

const color = z.string().optional().catch(undefined)
const businessRow = z.object({
  name: z.string(),
  address: z.array(z.string()),
  email: z.string(),
  phone: z.string(),
  branding: z.object({ primary: color, onPrimary: color, primaryText: color }),
  business_settings: z.object({ invoice_options: z.unknown() }),
})
const placed = z.object({
  business_id: z.string(),
  location_id: z.string(),
  revision: z.number(),
  number: z.string(),
  date: z.string(),
  ship_to: z.object({ name: z.string() }),
  pdf_path: z.string().nullable(),
})
const printRows = z.array(z.object({ submit_key: z.string(), invoice_id: z.string(), printer_email: z.string() }))

export function createWorkerStore(asServer: SupabaseClient): WorkerStore {
  const files = () => asServer.storage.from(BUCKET)
  const place = async (id: string) => rowsOf('the invoice', placed, await asServer.from('invoices').select('business_id, location_id, revision, number, date, ship_to, pdf_path').eq('id', id).single())

  /** The name it has everywhere, as it was issued. */
  const nameOf = ({ ship_to: shipTo, date, number, revision }: z.infer<typeof placed>) => invoiceFileName({ date, number, revision, shipTo })

  return {
    async due() {
      const rows = rowsOf('what is due', z.array(z.object({ confirmation_id: z.string() })), await asServer.rpc('due_confirmations'))
      return rows.map((row) => row.confirmation_id)
    },
    issue: async (confirmation) => z.string().nullable().parse(savedBy('Issuing the invoice', await asServer.rpc('issue_invoice', { p_confirmation: confirmation }))) !== null,
    async withoutPdf() {
      const result = await asServer.from('invoices').select('id').eq('imported', false).eq('status', 'issued').is('pdf_path', null).order('issued_at').limit(20)
      return rowsOf('the invoices', z.array(z.object({ id: z.string() })), result).map((row) => row.id)
    },
    async read(id) {
      const row = rowsOf('the invoice', invoiceRow.extend({ business_id: z.string() }), await asServer.from('invoices').select(`business_id, ${invoiceColumns}`).eq('id', id).single())
      const result = await asServer.from('businesses').select('name, address, email, phone, branding, business_settings (invoice_options)').eq('id', row.business_id).single()
      const { name, address, email, phone, branding, business_settings: settings } = rowsOf('the business', businessRow, result)
      const issuer = {
        name,
        address,
        email,
        phone,
        ...(branding.primary ? { primaryColor: branding.primary } : {}),
        ...withValue('onPrimaryColor', branding.onPrimary ?? onBrandColor(branding.primary, branding.primaryText)),
      }
      const replaced = row.replaces
        ? rowsOf('the replaced invoice', z.object({ number: z.string() }), await asServer.from('invoices').select('number').eq('id', row.replaces).single()).number
        : undefined
      return { id, document: invoiceDocument(row, issuer, settings.invoice_options, replaced) }
    },
    async keepPdf(id, pdf) {
      const row = await place(id)
      const path = `${row.business_id}/${row.location_id}/${id}/${nameOf(row)}`
      const kept = await files().upload(path, pdf, { contentType: 'application/pdf', upsert: false })
      // Kept by a run that ended before it could say so: it is the same invoice, so it stands.
      if (kept.error && !/exists/i.test(kept.error.message)) throw new Error('Keeping the PDF failed')
      const { error } = await asServer.from('invoices').update({ pdf_path: path }).eq('id', id).is('pdf_path', null)
      if (error) throw new Error(`Recording the PDF failed: ${error.code}`)
    },
    async withoutVoidCopy() {
      const result = await asServer.from('invoices').select('id').eq('imported', false).eq('status', 'void').is('void_pdf_path', null).order('voided_at').limit(20)
      return rowsOf('the voided invoices', z.array(z.object({ id: z.string() })), result).map((row) => row.id)
    },
    async keepVoidPdf(id, pdf) {
      const row = await place(id)
      const path = `${row.business_id}/${row.location_id}/${id}/${invoiceFileName({ date: row.date, number: row.number, revision: row.revision, shipTo: row.ship_to, voided: { reason: '' } })}`
      const kept = await files().upload(path, pdf, { contentType: 'application/pdf', upsert: false })
      if (kept.error && !/exists/i.test(kept.error.message)) throw new Error('Keeping the void copy failed')
      const { error } = await asServer.from('invoices').update({ void_pdf_path: path }).eq('id', id).is('void_pdf_path', null)
      if (error) throw new Error(`Recording the void copy failed: ${error.code}`)
    },
    async claimPrints() {
      const rows = rowsOf('the prints', printRows, await asServer.rpc('claim_automatic_prints'))
      return rows.map((row) => ({ submitKey: row.submit_key, invoiceId: row.invoice_id, email: row.printer_email }))
    },
    async link(id) {
      const row = await place(id)
      const { number, pdf_path: path } = row
      if (!path) throw new Error('The invoice has no PDF yet')
      const { data, error } = await files().createSignedUrl(path, LINK_SECONDS)
      if (error) throw new Error('Linking to the PDF failed')
      return { businessId: row.business_id, number, fileName: nameOf(row), url: data.signedUrl }
    },
    async finishPrint(submitKey, problem) {
      const outcome = problem === undefined ? { status: 'sent', sent_at: new Date().toISOString() } : { status: 'failed', error: problem.slice(0, 500) }
      const { error } = await asServer.from('print_jobs').update(outcome).eq('submit_key', submitKey).eq('status', 'sending')
      if (error) throw new Error(`Recording the print failed: ${error.code}`)
    },
  }
}

/** A field only when it has a value. */
function withValue<K extends string>(key: K, value: string | undefined): Partial<Record<K, string>> {
  return value ? ({ [key]: value } as Record<K, string>) : {}
}
