/**
 * What an invoice's PDF is called everywhere: date, number and location, with underscores
 * between them and between the words, such as `2026-11-26_5_Coral_Gables_Hospital.pdf`.
 * Plain letters and digits only, for printers and email. Pure, no I/O.
 */

import type { InvoiceDocument } from './invoicePdf.ts'

type Named = Pick<InvoiceDocument, 'date' | 'number' | 'revision' | 'delivery' | 'voided'> & { shipTo: { name: string } }

function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\p{M}'’.]/gu, '')
    .split(/[^A-Za-z0-9-]+/)
    .filter(Boolean)
    .join('_')
}

/** Each copy of one invoice has a name of its own. */
export function invoiceFileName({ date, number, shipTo, revision = 1, delivery, voided }: Named): string {
  const signed = delivery && (delivery.signedOnPaper ? 'signed_on_paper' : delivery.early ? 'signed_before_delivery' : 'signed')
  const parts = [date, plain(number), plain(shipTo.name), revision > 1 ? `r${revision}` : undefined, signed, voided ? 'void' : undefined]
  return `${parts.filter(Boolean).join('_')}.pdf`
}
