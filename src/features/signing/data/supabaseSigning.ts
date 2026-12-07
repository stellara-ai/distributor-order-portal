import { RefusedError } from '@core/orderInput'
import { latestCopy } from '@core/orderRows'
import { orderStatuses } from '@core/orderStatus'
import { arrivals, keptReasons, maySign, outcomes, signatureAhead, signingRules } from '@core/signing'
import * as z from 'zod'

import { placeOf } from '@/shared/api/business'
import { api } from '@/shared/api/client'
import { fileLink } from '@/shared/api/files'
import { callUseCase } from '@/shared/api/useCase'
import { ConnectionError } from '@/shared/connectionError'
import { dayIn } from '@/shared/dates'
import { SigningError } from '../model'
import type { SigningSource } from './source'

// A level's own answers on signing; anything unreadable is the level above's.
const signing = z.object({ arrival: z.enum(arrivals).optional(), reasons: keptReasons.optional(), checkItems: z.boolean().optional(), problemTypes: z.boolean().optional() }).catch({})
const row = z.object({
  reference: z.string(),
  location_id: z.string(),
  status: z.enum(orderStatuses),
  delivery_date: z.string(),
  confirmed_at: z.string().nullable(),
  locations: z.object({ name: z.string(), signing, clients: z.object({ client_signing: z.boolean().nullable(), signing, businesses: z.object({ client_signing: z.boolean(), signing }) }) }),
  invoices: z.array(
    z.object({
      number: z.string(),
      status: z.string(),
      imported: z.boolean(),
      total_cents: z.number(),
      pdf_path: z.string().nullable(),
      invoice_items: z.array(
        z.object({
          id: z.string(),
          position: z.number(),
          description: z.string(),
          unit: z.string(),
          quantity: z.number(),
          order_items: z.object({ name_en: z.string(), name_es: z.string(), unit_en: z.string(), unit_es: z.string() }).nullable(),
        }),
      ),
    }),
  ),
  deliveries: z.array(z.object({ outcome: z.enum(outcomes), signer_name: z.string().nullable(), signed_at: z.string(), signed_pdf_path: z.string().nullable() })),
})
const signerRows = z.array(z.object({ id: z.string(), name: z.string() }))

function signingError(error: unknown): SigningError {
  if (error instanceof ConnectionError) return new SigningError('offline')
  if (error instanceof RefusedError && (error.refusal === 'closed' || error.refusal === 'not_issued')) return new SigningError('closed')
  // Said as it is, so the person asks their office rather than trying again.
  if (error instanceof RefusedError && error.refusal === 'not_allowed') return new SigningError('notAllowed')
  return new SigningError('failed')
}

export function createSupabaseSigning(): SigningSource {
  return {
    key: 'supabase',
    async getInvoice(reference, role) {
      const { business, person } = await placeOf(role === 'staff' ? 'staff' : 'client')
      const { data, error } = await api()
        .from('orders')
        .select(
          'reference, location_id, status, delivery_date, confirmed_at, locations (name, signing, clients (client_signing, signing, businesses (client_signing, signing))), ' +
            'invoices (number, status, imported, total_cents, pdf_path, invoice_items (id, position, description, unit, quantity, order_items (name_en, name_es, unit_en, unit_es))), ' +
            'deliveries (outcome, signer_name, signed_at, signed_pdf_path)',
        )
        .eq('business_id', business.id)
        .eq('reference', reference)
        .maybeSingle()
      if (error) throw new Error(`Reading the invoice failed: ${error.code}`)
      if (data === null) return null
      const order = row.parse(data)
      const invoice = order.invoices.find(({ status, imported }) => status === 'issued' && !imported)
      if (!invoice) return null
      // A signature on an invoice voided or revised since counts no more.
      const early = signatureAhead({
        status: order.status,
        ...(order.confirmed_at ? { confirmedAt: order.confirmed_at } : {}),
        signed: order.deliveries.map((delivery) => ({ ...delivery, signedAt: delivery.signed_at })),
      })
      const signers = await api().rpc('location_signers', { p_location: order.location_id })
      if (signers.error) throw new Error(`Reading who signs failed: ${signers.error.code}`)
      const { clients } = order.locations
      const today = dayIn(new Date(), business.timeZone)
      const path = latestCopy(invoice.pdf_path, order.deliveries)
      return {
        reference,
        locationId: order.location_id,
        locationName: order.locations.name,
        number: invoice.number,
        total: invoice.total_cents,
        file: path ? { number: invoice.number, path } : 'coming',
        deliveryDate: order.delivery_date,
        beforeDay: today < order.delivery_date,
        lines: [...invoice.invoice_items]
          .sort((a, b) => a.position - b.position)
          .map(({ id, description, unit, quantity, order_items: item }) => ({
            id,
            quantity,
            name: { en: item?.name_en ?? description, es: item?.name_es ?? description },
            unit: { en: item?.unit_en ?? unit, es: item?.unit_es ?? unit },
          })),
        // Their own name is there already.
        signers: signerRows.parse(signers.data).filter(({ name }) => role === 'staff' || name.trim().toLowerCase() !== person.name.trim().toLowerCase()),
        ...(role === 'client' ? { self: person.name } : {}),
        may: maySign(
          { status: order.status, issued: true, deliveryDate: order.delivery_date, signedEarly: early !== undefined },
          { role, clientSigning: clients.client_signing ?? clients.businesses.client_signing, today },
        ),
        ...(early?.signer_name ? { early: { signerName: early.signer_name, signedAt: early.signed_at } } : {}),
        rules: signingRules(clients.businesses.signing, clients.signing, order.locations.signing),
      }
    },
    invoiceLink: (path) => fileLink('invoices', path),
    async record(delivery) {
      try {
        await callUseCase('signing', 'recordDelivery', delivery)
      } catch (error) {
        throw signingError(error)
      }
    },
  }
}
