import * as z from 'zod'

import { api } from './client'
import { fileLink } from './files'

const kept = z.object({ status: z.enum(['issued', 'void']), pdf_path: z.string().nullable(), void_pdf_path: z.string().nullable() })

/**
 * A link to one invoice's PDF, read with the person's own rights: a voided one's copy stamped VOID
 * (as issued until that copy is drawn). Null while it has no PDF yet.
 */
export async function invoiceLinkById(invoiceId: string): Promise<string | null> {
  const { data, error } = await api().from('invoices').select('status, pdf_path, void_pdf_path').eq('id', invoiceId).maybeSingle()
  if (error) throw new Error(`Reading the invoice failed: ${error.code}`)
  if (!data) return null
  const row = kept.parse(data)
  const path = row.status === 'void' ? (row.void_pdf_path ?? row.pdf_path) : row.pdf_path
  return path ? fileLink('invoices', path) : null
}
