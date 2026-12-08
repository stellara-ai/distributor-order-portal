import { keptActionReasons } from '@core/actionReasons'
import { creditReasons } from '@core/creditMemos'
import { arrivals, keptReasons, usualSigning } from '@core/signing'
import { checkedAddress } from '@core/address'
import type { SiteBrand } from '@core/brandFromSite'
import { StaleOrderError } from '@core/chefChanges'
import { deliverySetting } from '@core/deliverySetting'
import { invoiceColumns, invoiceDocument, invoiceRow } from '@core/invoiceRows'
import { eventSettings, levels, orderEvents, sides } from '@core/events'
import { personChannels } from '@core/notifications'
import { RefusedError } from '@core/orderInput'
import type { IsoDate } from '@core/ordering'
import { type OrderSearch, PAGE_SIZE } from '@core/orderSearch'
import { isTerms, paymentMethods, statementGroupings } from '@core/payments'
import { statementStatuses } from '@core/statements'
import { isPermission, type Permission } from '@core/permissions'
import * as z from 'zod'

import { placeOf } from '@/shared/api/business'
import { allRows, createCatalogReader } from '@/shared/api/catalog'
import { api } from '@/shared/api/client'
import { createPhotoLinks, createProductPhotoReader } from '@/shared/api/productPhotos'
import { fileLink } from '@/shared/api/files'
import { onRowsChanged } from '@/shared/api/live'
import { readOrderHistory } from '@/shared/api/orderHistory'
import { callUseCase } from '@/shared/api/useCase'
import { isIssuedHere, latestCopy, orderColumns, orderFrom, orderRow, signedColumns } from '@core/orderRows'
import { UndoExpiredError } from '@core/orderStatus'
import { dayIn } from '@/shared/dates'
import type { OfficeInvoice } from '../model/invoice'
import type { RoleEntry } from '../model/roles'
import type { OfficeOrder } from '../model'
import type { InvoicePayment } from '../model/payments'
import { exportInvoicePdfs, exportInvoiceSheet, exportOrderSheet } from './invoiceExport'
import type { OfficeSource } from './source'
import { searchArgs } from './searchArgs'
import type { SavedView } from '../model/savedViews'


/** A level's events as the server reads them: each level's own answers, business first. */
const eventLevelView = z.object({
  level: z.enum(levels),
  chain: z.array(z.object({ level: z.enum(levels), values: z.array(z.object({ side: z.enum(sides), event: z.enum(orderEvents), setting: z.enum(eventSettings), value: z.boolean() })) })),
  everyone: z.object({ own: z.boolean().nullable(), inherited: z.boolean() }),
})

const locationColumns = 'locations (id, name, clients (name), location_contacts (role, email, phone, active))'
const alertColumns = 'office_alerts (kind, details, resolved_at, resolver:memberships!office_alerts_resolved_by_business_id_fkey (name))'
const alert = z.object({
  kind: z.string(),
  details: z.object({ told: z.boolean().optional() }).catch({}),
  resolved_at: z.string().nullable().default(null),
  resolver: z.object({ name: z.string() }).nullable().default(null),
})
const contact = z.object({ role: z.string(), email: z.string().nullable(), phone: z.string().nullable(), active: z.boolean() })
const officeRows = z.array(
  orderRow.extend({ id: z.string(), office_alerts: z.array(alert), locations: z.object({ id: z.string(), name: z.string(), clients: z.object({ name: z.string() }), location_contacts: z.array(contact) }) }),
)

/** Where each issued invoice stands with money, from the one view that works it out. */
const creditableAnswer = z.object({
  invoiceId: z.string(),
  number: z.string(),
  creditable: z.boolean(),
  lines: z.array(
    z.object({
      itemId: z.string(),
      lineOf: z.string().optional(),
      description: z.string(),
      unit: z.string(),
      quantity: z.number(),
      unitPriceCents: z.number(),
      amountCents: z.number(),
      creditedQuantity: z.number(),
      creditedCents: z.number(),
    }),
  ),
  memos: z.array(
    z.object({
      id: z.string(),
      number: z.string(),
      invoiceId: z.string(),
      issuedAt: z.string(),
      totalCents: z.number(),
      status: z.enum(['issued', 'void']),
      memo: z.string().optional(),
      voidReason: z.string().optional(),
      voidedAt: z.string().optional(),
      lines: z.array(z.object({ itemId: z.string(), lineOf: z.string().optional(), description: z.string(), unit: z.string(), quantity: z.number(), reason: z.enum(creditReasons), amountCents: z.number() })),
    }),
  ),
})
const issuedMemoAnswer = z.object({ memoId: z.string(), number: z.string(), totalCents: z.number(), returnedCents: z.number() })
const voidedMemoAnswer = z.object({ memoId: z.string(), number: z.string(), voided: z.boolean() })
const balanceColumns = 'order_id, id, client_id, status, total_cents, credited_cents, paid_cents, owed_cents, due_on, days_overdue, last_paid_on'
const balanceRows = z.array(
  z.object({
    order_id: z.string(),
    id: z.string(),
    client_id: z.string(),
    status: z.enum(['unpaid', 'partly_paid', 'paid']),
    total_cents: z.number(),
    credited_cents: z.number(),
    paid_cents: z.number(),
    owed_cents: z.number(),
    due_on: z.string(),
    days_overdue: z.number(),
    last_paid_on: z.string().nullable(),
  }),
)
const balance = { owedCents: z.number(), overdueCents: z.number(), currentCents: z.number(), overdue1to30Cents: z.number(), overdue31to60Cents: z.number(), overdue61to90Cents: z.number(), overdue90PlusCents: z.number() }
const billingContact = z.object({ id: z.string(), name: z.string().optional(), email: z.string(), receivesStatements: z.boolean(), receivesReceipts: z.boolean() })
const clientBalanceAnswer = z.object({
  clientId: z.string(),
  clientName: z.string(),
  ...balance,
  creditCents: z.number(),
  terms: z.object({ days: z.number().refine(isTerms), own: z.boolean() }),
  locations: z.array(z.object({ locationId: z.string(), locationName: z.string(), ...balance })),
  billingContacts: z.array(billingContact),
})
const agingAnswer = z.object({
  clients: z.array(z.object({ clientId: z.string(), clientName: z.string(), creditCents: z.number(), ...balance })),
  totals: z.object({ creditCents: z.number(), ...balance }),
})
const statementTotals = z.object({ owedCents: z.number(), overdueCents: z.number(), creditCents: z.number(), dueCents: z.number() })
const statementRecord = z.object({
  id: z.string(),
  number: z.number(),
  clientId: z.string(),
  clientName: z.string(),
  locationId: z.string().optional(),
  locationName: z.string().optional(),
  asOf: z.string(),
  status: z.enum(statementStatuses),
  totals: statementTotals,
  invoiceCount: z.number(),
  preparedAt: z.string(),
  preparedBy: z.string().optional(),
  sentAt: z.string().optional(),
  sentTo: z.array(z.string()),
  ready: z.boolean(),
  failure: z.string().optional(),
  cancelReason: z.string().optional(),
})
const statementLine = z.object({
  invoiceId: z.string(),
  number: z.string(),
  date: z.string(),
  dueOn: z.string(),
  locationId: z.string(),
  locationName: z.string(),
  totalCents: z.number(),
  paidCents: z.number(),
  owedCents: z.number(),
  daysOverdue: z.number(),
  revision: z.number(),
})
const statementDetail = statementRecord.extend({
  sections: z.array(z.object({ locationId: z.string(), locationName: z.string(), lines: z.array(statementLine), owedCents: z.number(), overdueCents: z.number() })),
  files: z.object({ pdf: z.string(), sheet: z.string().optional() }).optional(),
  sends: z.array(z.object({ to: z.string(), round: z.number(), status: z.enum(['waiting', 'sending', 'sent', 'failed']), at: z.string() })),
  payments: z.array(z.object({ id: z.string(), receivedOn: z.string(), amountCents: z.number(), reference: z.string().optional() })),
})
const preparedAnswer = z.union([
  z.object({ statementId: z.string(), number: z.number(), ready: z.boolean() }),
  z.object({ statementId: z.null() }).transform(() => ({ statementId: null })),
])
const owedAnswer = z.object({
  invoices: z.array(
    z.object({
      id: z.string(),
      number: z.string(),
      date: z.string(),
      dueOn: z.string(),
      clientId: z.string(),
      clientName: z.string(),
      locationId: z.string(),
      locationName: z.string(),
      totalCents: z.number(),
      paidCents: z.number(),
      owedCents: z.number(),
      daysOverdue: z.number(),
      status: z.enum(['unpaid', 'partly_paid', 'paid']),
    }),
  ),
  creditCents: z.number().default(0),
  methods: z.array(z.enum(paymentMethods)),
})
const openingBalanceSet = z.object({ asOf: z.string(), at: z.string(), payments: z.number(), cents: z.number() })
const openingPreview = z.object({
  asOf: z.string(),
  invoices: z.array(z.object({ id: z.string(), number: z.string(), date: z.string(), owedCents: z.number(), clientId: z.string(), clientName: z.string() })),
  clients: z.array(z.object({ clientId: z.string(), clientName: z.string(), amountCents: z.number(), invoices: z.number() })),
  open: z.array(z.string()),
  notFound: z.array(z.string()),
})
const openingDone = z.object({ payments: z.number(), cents: z.number(), open: z.array(z.string()), notFound: z.array(z.string()) })
const paymentsAnswer = z.object({
  payments: z.array(
    z.object({
      id: z.string(),
      clientId: z.string(),
      clientName: z.string(),
      receivedOn: z.string(),
      amountCents: z.number(),
      method: z.enum([...paymentMethods, 'opening_balance']),
      reference: z.string().optional(),
      note: z.string().optional(),
      statementId: z.string().optional(),
      recordedBy: z.string().optional(),
      recordedAt: z.string(),
      reversed: z.object({ kind: z.string(), reason: z.string(), at: z.string() }).optional(),
      creditCents: z.number(),
      applications: z.array(z.object({ id: z.string(), invoiceId: z.string(), invoiceNumber: z.string(), appliedCents: z.number(), amountCents: z.number() })),
    }),
  ),
})
const printerRows = z.array(z.object({ id: z.string(), name: z.string(), is_default: z.boolean() }))
const signedCopies = z.array(z.object({ signed_at: z.string(), signed_pdf_path: z.string().nullable() }))
const printJobRows = z.array(
  z.object({
    automatic: z.boolean(),
    status: z.string(),
    attempts: z.number(),
    invoice_id: z.string(),
    invoices: z.object({ number: z.string(), orders: z.object({ reference: z.string() }) }),
  }),
)
const printAnswer = z.object({ status: z.enum(['sending', 'sent']) })
const changedOrder = z.object({ reference: z.string() })
/** A file as base64, a piece at a time so a large one does not overflow the call stack. */
async function base64Of(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let text = ''
  for (let start = 0; start < bytes.length; start += 0x8000) text += String.fromCharCode(...bytes.subarray(start, start + 0x8000))
  return btoa(text)
}

const routeBook = z.object({
  routes: z.array(z.object({ id: z.string(), name: z.string(), driverId: z.string().nullable(), stops: z.array(z.string()) })),
  dayDrivers: z.array(z.object({ routeId: z.string(), day: z.string(), driverId: z.string() })),
  dayStops: z.array(z.object({ locationId: z.string(), day: z.string(), routeId: z.string() })),
  drivers: z.array(z.object({ id: z.string(), name: z.string() })),
  locations: z.array(z.object({ id: z.string(), name: z.string(), clientName: z.string() })),
})
const clientSummaries = z.array(z.object({ id: z.string(), name: z.string(), active: z.boolean(), locations: z.number(), people: z.number() }))
const lookupOf = <T extends z.ZodType>(result: T) =>
  z.discriminatedUnion('status', [z.object({ status: z.literal('ok'), result }), z.object({ status: z.literal('limit') }), z.object({ status: z.literal('unavailable') })])
const suggestionsAnswer = lookupOf(z.array(z.object({ id: z.string(), main: z.string(), secondary: z.string() })))
const pickAnswer = lookupOf(checkedAddress.nullable())
const checkAnswer = lookupOf(z.object({ suggested: checkedAddress.nullable(), next: z.enum(['accept', 'confirm', 'fix']) }))
const clientDetail = z.object({
  client: z.object({ id: z.string(), name: z.string(), billingAddress: z.array(z.string()), billingPlace: checkedAddress.nullable().optional(), language: z.enum(['en', 'es']).nullable(), active: z.boolean(), priceListId: z.string().nullable().optional() }),
  locations: z.array(z.object({ id: z.string(), name: z.string(), address: z.array(z.string()), addressPlace: checkedAddress.nullable().optional(), active: z.boolean(), phone: z.string().optional(), email: z.string().optional(), notify: z.array(z.string()), priceListId: z.string().nullable().optional() })),
  people: z.array(z.object({ id: z.string(), name: z.string(), email: z.string(), phone: z.string().optional(), language: z.enum(['en', 'es']), channels: z.array(z.enum(personChannels)), all: z.boolean(), locations: z.array(z.string()), roleId: z.string(), locationRoles: z.record(z.string(), z.string()) })),
})
const roleEntries = z.array(z.object({ id: z.string(), ready: z.enum(['admin', 'billing', 'driver', 'customer', 'customer_view']).optional(), name: z.string().optional(), description: z.string().optional(), permissions: z.array(z.string().refine(isPermission)), people: z.number() }))
const savedRoute = z.object({ id: z.string() }).partial().passthrough()
const localized = z.object({ en: z.string(), es: z.string() })
const productBook = z.object({
  photoGenerator: z.boolean().optional(),
  categories: z.array(z.object({ id: z.string(), name: localized })),
  products: z.array(
    z.object({ id: z.string(), itemCode: z.string().nullable(), name: localized, unit: localized, categoryId: z.string(), traceability: z.boolean(), active: z.boolean(), photo: z.object({ large: z.string(), thumb: z.string().nullable() }).optional() }),
  ),
})
const imported = z.object({ added: z.number(), changed: z.number(), same: z.number() })
const priceListSummaries = z.array(
  z.object({ id: z.string(), name: z.string(), isDefault: z.boolean(), priced: z.number(), clients: z.array(z.object({ id: z.string(), name: z.string() })), locations: z.array(z.object({ id: z.string(), name: z.string(), clientName: z.string() })) }),
)
const flags = z.object({ order_confirmed: z.boolean(), order_changed_by_office: z.boolean(), delivery_moved: z.boolean(), order_delivered: z.boolean(), cancel_answered: z.boolean(), invoice_corrected: z.boolean().default(true) })
const signingChoices = z.object({ arrival: z.enum(arrivals).optional(), reasons: keptReasons.optional(), checkItems: z.boolean().optional() }).default({})
const terms = z.number().refine(isTerms)
const clientPayments = z.object({ terms, grouping: z.enum(statementGroupings), receipts: z.boolean(), customersSee: z.boolean() })
const clientSettings = z.object({
  defaults: z.object({ clientSigns: z.boolean(), seesChanges: z.boolean(), everyone: z.boolean(), tellSigner: z.boolean().default(true), allowances: flags, signing: z.object({ arrival: z.enum(arrivals), reasons: keptReasons, checkItems: z.boolean(), problemTypes: z.boolean() }).default(usualSigning), payments: clientPayments }),
  client: z.object({ clientSigns: z.boolean().nullable(), signing: signingChoices, payments: clientPayments.partial().default({}) }),
  locations: z.array(z.object({ id: z.string(), seesChanges: z.boolean().nullable(), everyone: z.boolean().nullable(), tellSigner: z.boolean().nullable().default(null), allowances: flags.partial(), signing: signingChoices })),
})
const priceListDetail = z.object({ id: z.string(), name: z.string(), isDefault: z.boolean(), prices: z.record(z.string(), z.number()) })
const photoRequestRows = z.array(
  z.object({ id: z.string(), product_id: z.string(), status: z.enum(['waiting', 'applied', 'ready']), photo: z.object({ large: z.string(), thumb: z.string() }).nullable(), created_at: z.string() }),
)
const memberRows = z.array(z.object({ id: z.string(), name: z.string(), email: z.string(), phone: z.string().optional(), roleId: z.string(), channels: z.array(z.enum(personChannels)), you: z.boolean() }))
const printerEntries = z.array(z.object({ id: z.string(), name: z.string(), email: z.string(), isDefault: z.boolean() }))
const savedViewRows = z.array(z.object({ id: z.string(), name: z.string(), search: z.record(z.string(), z.string()), shared: z.boolean(), user_id: z.string(), maker_name: z.string() }))
const viewBarRows = z.array(z.object({ views: z.array(z.string()) }))
const settingsAnswer = z.object({
  editor: z.enum(['admin', 'platform']),
  values: z.record(z.string(), z.unknown()),
  facts: z.object({ officeUsers: z.number() }),
  onboarded: z.boolean(),
})

/** The server's refusals that the screens tell apart: the order is not as they show it, or it is too late to undo. */
function asTheScreensKnow(error: unknown): unknown {
  if (!(error instanceof RefusedError)) return error
  if (error.refusal === 'stale' || error.refusal === 'closed' || error.refusal === 'invoiced') return new StaleOrderError()
  return error.refusal === 'undo_expired' ? new UndoExpiredError() : error
}

/** Something to look at: open while any is, else the last one handled, by whom and when. */
function lookOf(alerts: readonly z.infer<typeof alert>[]): Pick<OfficeOrder, 'look'> {
  const looks = alerts.filter(({ kind }) => kind === 'needs_look')
  if (looks.length === 0) return {}
  if (looks.some(({ resolved_at }) => resolved_at === null)) return { look: {} }
  const last = looks.reduce((latest, item) => ((item.resolved_at ?? '') > (latest.resolved_at ?? '') ? item : latest))
  return { look: { ...(last.resolver ? { handledBy: last.resolver.name } : {}), ...(last.resolved_at ? { handledAt: last.resolved_at } : {}) } }
}

function paymentOf(row: z.infer<typeof balanceRows>[number]): InvoicePayment {
  return {
    invoiceId: row.id,
    clientId: row.client_id,
    status: row.status,
    totalCents: row.total_cents,
    ...(row.credited_cents > 0 ? { creditedCents: row.credited_cents } : {}),
    paidCents: row.paid_cents,
    owedCents: row.owed_cents,
    dueOn: row.due_on,
    daysOverdue: row.days_overdue,
    ...(row.last_paid_on ? { lastPaidOn: row.last_paid_on } : {}),
  }
}

/**
 * Each order's invoice with where it stands with money. A few orders are read by id; the whole
 * list reads every balance of the business, page by page, rather than a query too long to send.
 */
async function withPayments(businessId: string, rows: z.infer<typeof officeRows>): Promise<OfficeOrder[]> {
  const invoiced = rows.filter((row) => row.invoices?.some(({ status }) => status === 'issued')).map((row) => row.id)
  if (invoiced.length === 0) return rows.map((row) => officeOrder(row))
  const read =
    invoiced.length > 100
      ? await allRows("the invoices' balances", (from, to) => api().from('invoice_balances').select(balanceColumns).eq('business_id', businessId).order('id').range(from, to))
      : await api()
          .from('invoice_balances')
          .select(balanceColumns)
          .in('order_id', invoiced)
          .then(({ data, error }) => {
            if (error) throw new Error(`Reading the invoices' balances failed: ${error.code}`)
            return data
          })
  const byOrder = new Map(balanceRows.parse(read).map((row) => [row.order_id, paymentOf(row)]))
  return rows.map((row) => officeOrder(row, byOrder.get(row.id)))
}

function officeOrder({ locations, office_alerts: alerts, ...row }: z.infer<typeof officeRows>[number], payment?: InvoicePayment): OfficeOrder {
  const reach = locations.location_contacts.find(({ role, active }) => active && role === 'orders')
  const issued = row.invoices?.find(({ status }) => status === 'issued')
  return {
    ...orderFrom(row),
    invoiced: issued !== undefined,
    ...(issued ? { invoiceNumber: issued.number } : {}),
    ...(issued && payment ? { payment } : {}),
    newSigner: alerts.some(({ kind }) => kind === 'new_signer'),
    newSignerUntold: alerts.some(({ kind, details }) => kind === 'new_signer' && details.told === false),
    ...lookOf(alerts),
    signable: row.status === 'confirmed' && isIssuedHere(row),
    location: {
      id: locations.id,
      name: locations.name,
      clientName: locations.clients.name,
      ...(reach?.phone ? { phone: reach.phone } : {}),
      ...(reach?.email ? { email: reach.email } : {}),
    },
  }
}

/** The office's screens on the business's own data, read as the signed-in person. */
export function createSupabaseOffice(): OfficeSource {
  async function orders(reference?: string): Promise<OfficeOrder[]> {
    const { business } = await placeOf('admin')
    const rows = await allRows('the orders', (from, to) => {
      const wanted = api().from('orders').select(`id, ${orderColumns}, ${locationColumns}, ${signedColumns}, ${alertColumns}`).eq('business_id', business.id)
      return (reference === undefined ? wanted : wanted.eq('reference', reference)).order('sent_at', { ascending: false }).order('id').range(from, to)
    })
    return withPayments(business.id, officeRows.parse(rows))
  }

  /** One page of a search: the server finds the references in order; they are then read as any order. */
  async function searchOrders(search: OrderSearch, today: IsoDate, page: number): Promise<{ orders: OfficeOrder[]; matches: number }> {
    const { business } = await placeOf('admin')
    const { data, error } = await api().rpc('search_orders', searchArgs(business.id, search, today, PAGE_SIZE, page * PAGE_SIZE))
    if (error) throw new Error(`Searching the orders failed: ${error.code}`)
    const found = z.array(z.object({ reference: z.string(), matches: z.number() })).parse(data)
    if (found.length === 0) return { orders: [], matches: 0 }
    const references = found.map((row) => row.reference)
    const byReference = new Map((await ordersByReference(references)).map((order) => [order.reference, order]))
    return { orders: references.flatMap((reference) => byReference.get(reference) ?? []), matches: found[0]?.matches ?? 0 }
  }

  /** Whole orders by reference, as the screens read them: through the person's own rights. */
  async function ordersByReference(references: string[]): Promise<OfficeOrder[]> {
    const { business } = await placeOf('admin')
    const { data: rows, error } = await api().from('orders').select(`id, ${orderColumns}, ${locationColumns}, ${signedColumns}, ${alertColumns}`).eq('business_id', business.id).in('reference', references)
    if (error) throw new Error(`Reading the orders found failed: ${error.code}`)
    return withPayments(business.id, officeRows.parse(rows))
  }

  /** The server saves it; the order is then read as any other. */
  async function saved(action: string, input: unknown): Promise<OfficeOrder> {
    try {
      const { reference } = changedOrder.parse(await callUseCase('orders', action, input))
      const [order] = await orders(reference)
      if (!order) throw new Error(`Order ${reference} cannot be read after it was saved.`)
      return order
    } catch (error) {
      throw asTheScreensKnow(error)
    }
  }

  return {
    key: 'supabase',
    async getSession() {
      const { business, person } = await placeOf('admin')
      const [held, kept] = await Promise.all([
        api().rpc('my_permissions', { p_business: business.id }),
        api().from('business_settings').select('correction_method, reasons').eq('business_id', business.id).maybeSingle(),
      ])
      if (held.error) throw new Error(`Reading what the person may do failed: ${held.error.code}`)
      const permissions = z.array(z.string()).parse(held.data ?? []).filter(isPermission) as Permission[]
      // Unreadable or unset, the default: void and replace.
      const correctionMethod = z.object({ correction_method: z.enum(['void_and_replace', 'revise', 'ask']) }).nullable().catch(null).parse(kept.data)?.correction_method ?? 'void_and_replace'
      const actionReasons = z.object({ reasons: keptActionReasons }).nullable().catch(null).parse(kept.data)?.reasons ?? {}
      return { person, brand: business.brand, today: dayIn(new Date(), business.timeZone), timeZone: business.timeZone, deliveryWeekdays: business.deliveryWeekdays, permissions, correctionMethod, actionReasons }
    },
    listOrders: () => orders(),
    searchOrders,
    exportInvoices: (kind, target, today, words) => (kind === 'sheet' ? exportInvoiceSheet(target, today, words) : exportInvoicePdfs(target, today)),
    exportOrders: (target, today, words) => exportOrderSheet(target, today, words, ordersByReference),
    listenForOrders: (changed) => onRowsChanged('orders', changed),
    getCatalog: createCatalogReader(),
    getDeliveryTimes: async () => (await placeOf('admin')).business.deliveryTimes,
    async getInvoice(reference): Promise<OfficeInvoice | null> {
      const { business } = await placeOf('admin')
      const [invoice, settings] = await Promise.all([
        api()
          .from('invoices')
          .select(`pdf_path, imported, deliveries (signed_at, signed_pdf_path), ${invoiceColumns}`)
          .eq('business_id', business.id)
          .eq('orders.reference', reference)
          .eq('status', 'issued')
          .maybeSingle(),
        api().from('business_settings').select('invoice_options').eq('business_id', business.id).single(),
      ])
      if (invoice.error) throw new Error(`Reading the invoice failed: ${invoice.error.code}`)
      if (settings.error) throw new Error(`Reading the invoice settings failed: ${settings.error.code}`)
      if (invoice.data === null) return null
      const row = invoiceRow.extend({ pdf_path: z.string().nullable(), imported: z.boolean(), deliveries: signedCopies }).parse(invoice.data)
      const path = latestCopy(row.pdf_path, row.deliveries)
      if (path) {
        const kept = await api().storage.from('invoices').download(path)
        if (kept.error) throw new Error('Reading the invoice PDF failed')
        return { number: row.number, pdf: new Blob([kept.data], { type: 'application/pdf' }), path }
      }
      // Issued a moment ago: its PDF is on the way. Only one from before the portal is drawn here.
      if (!row.imported) return null
      const { name, address, email, phone, brand } = business
      const issuer = {
        name,
        address,
        email,
        phone,
        ...(brand.primary ? { primaryColor: brand.primary } : {}),
        ...(brand.onPrimary ? { onPrimaryColor: brand.onPrimary } : {}),
      }
      // Read only when an invoice is asked for: the PDF library is large.
      const { drawInvoice } = await import('@core/invoicePdf')
      const pdf = await drawInvoice(invoiceDocument(row, issuer, settings.data.invoice_options))
      return { number: row.number, pdf: new Blob([new Uint8Array(pdf)], { type: 'application/pdf' }) }
    },
    async listPrinters() {
      const { business } = await placeOf('admin')
      const { data, error } = await api().from('printers').select('id, name, is_default').eq('business_id', business.id).eq('active', true).order('is_default', { ascending: false }).order('name')
      if (error) throw new Error(`Reading the printers failed: ${error.code}`)
      return printerRows.parse(data).map(({ id, name, is_default: isDefault }) => ({ id, name, isDefault }))
    },
    signatureLink: (path) => fileLink('delivery-proofs', path),
    orderHistory: readOrderHistory,
    invoiceLink: (path) => fileLink('invoices', path),
    async listPrintProblems() {
      const { business } = await placeOf('admin')
      const { data, error } = await api()
        .from('print_jobs')
        .select('automatic, status, attempts, invoice_id, invoices (number, orders (reference))')
        .eq('business_id', business.id)
        .in('status', ['failed', 'sent'])
        .gte('created_at', new Date(Date.now() - 7 * 86_400_000).toISOString())
        .order('created_at')
        .limit(1000)
      if (error) throw new Error(`Reading the prints failed: ${error.code}`)
      const jobs = printJobRows.parse(data)
      const sent = new Set(jobs.filter(({ status }) => status === 'sent').map((job) => job.invoice_id))
      return jobs
        .filter((job) => job.automatic && job.status === 'failed' && job.attempts >= 3 && !sent.has(job.invoice_id))
        .map(({ invoices: { number, orders: order } }) => ({ number, reference: order.reference }))
    },
    printInvoice: async (reference, printerId, submitKey) => printAnswer.parse(await callUseCase('print', 'printInvoice', { reference, printerId, submitKey })).status,
    confirmOrder: (reference, revision) => saved('confirmOrder', { reference, revision }),
    undoConfirm: (reference, confirmedAt) => saved('undoConfirm', { reference, confirmedAt }),
    editLine: (reference, revision, edit) => saved('editLine', { reference, revision, edit }),
    addLine: (reference, revision, line) => saved('addLine', { reference, revision, line }),
    answerCancel: (reference, revision, cancel) => saved('answerCancel', { reference, revision, cancel }),
    cancelOrder: (reference, revision, { reason, other }) => saved('cancelOrderByBusiness', { reference, revision, reason, ...(other ? { other } : {}) }),
    correctInvoice: (reference, revision, { reason, other }, method, cancel) => saved('correctInvoice', { reference, revision, reason, method, cancel, ...(other ? { other } : {}) }),
    moveDelivery: (reference, revision, day) => saved('moveDelivery', { reference, revision, day }),
    handleLook: (reference) => saved('handleLook', { reference }),
    saveDeliveryTimes: async (setting) => deliverySetting.parse(await callUseCase('orders', 'saveDeliveryTimes', setting)),
    listOwedInvoices: async (clientId) => owedAnswer.parse(await callUseCase('payments', 'listOwedInvoices', { clientId })),
    clientBalance: async (clientId) => clientBalanceAnswer.parse(await callUseCase('payments', 'clientBalance', { clientId })),
    saveBillingContacts: async (clientId, contacts) => z.object({ contacts: z.array(billingContact) }).parse(await callUseCase('payments', 'saveBillingContacts', { clientId, contacts })).contacts,
    async saveClientPayments(clientId, own) {
      await callUseCase('settings', 'saveClientPayments', { clientId, ...own })
    },
    findPayments: async (filter) => paymentsAnswer.parse(await callUseCase('payments', 'findPayments', filter)).payments,
    agingReport: async () => agingAnswer.parse(await callUseCase('payments', 'agingReport', {})),
    listStatements: async (filter) => z.object({ statements: z.array(statementRecord) }).parse(await callUseCase('payments', 'listStatements', filter)).statements,
    getStatement: async (statementId) => statementDetail.parse(await callUseCase('payments', 'getStatement', { statementId })),
    prepareStatement: async (request) => preparedAnswer.parse(await callUseCase('payments', 'prepareStatement', request)),
    sendStatement: async (request) => z.object({ sent: z.number(), failed: z.number() }).parse(await callUseCase('payments', 'sendStatement', request)),
    async cancelStatement(statementId, reason) {
      await callUseCase('payments', 'cancelStatement', { statementId, reason })
    },
    recordPayment: async (payment) => z.object({ paymentId: z.string(), creditCents: z.number() }).parse(await callUseCase('payments', 'recordPayment', payment)),
    reversePayment: async (paymentId, kind, reason) => {
      await callUseCase('payments', 'reversePayment', { paymentId, kind, reason })
    },
    reverseApplication: async (applicationId, reason) => z.object({ returnedCents: z.number() }).parse(await callUseCase('payments', 'reverseApplication', { applicationId, reason })).returnedCents,
    creditMemos: async (invoiceId) => creditableAnswer.parse(await callUseCase('payments', 'creditMemos', { invoiceId })),
    issueCreditMemo: async (request) => issuedMemoAnswer.parse(await callUseCase('payments', 'issueCreditMemo', request)),
    voidCreditMemo: async (memoId, reason) => voidedMemoAnswer.parse(await callUseCase('payments', 'voidCreditMemo', { memoId, reason })),
    applyCredit: async (clientId, invoiceId, requestId, amountCents) =>
      z.object({ appliedCents: z.number() }).parse(await callUseCase('payments', 'applyCredit', { clientId, invoiceId, requestId, ...(amountCents === undefined ? {} : { amountCents }) })).appliedCents,
    openingBalance: async () => z.object({ set: openingBalanceSet.nullable() }).parse(await callUseCase('payments', 'openingBalance', {})).set,
    previewOpeningBalance: async (asOf) => openingPreview.parse(await callUseCase('payments', 'previewOpeningBalance', { asOf })),
    setOpeningBalance: async (request) => openingDone.parse(await callUseCase('payments', 'setOpeningBalance', request)),
    getSettings: async () => settingsAnswer.parse(await callUseCase('settings', 'readSettings', {})),
    async changeSettings(changes, confirmed) {
      await callUseCase('settings', 'changeSettings', { changes, confirmed })
    },
    listMembers: async () => memberRows.parse(await callUseCase('settings', 'listMembers', {})),
    async inviteMember({ channels, ...member }) {
      const { id } = savedRoute.parse(await callUseCase('settings', 'inviteMember', member))
      await callUseCase('settings', 'setPersonChannels', { id, channels })
      return id
    },
    async changeMember({ channels, ...change }) {
      await callUseCase('settings', 'changeMember', change)
      if (!change.remove && channels) await callUseCase('settings', 'setPersonChannels', { id: change.id, channels })
    },
    async listSavedViews(): Promise<SavedView[]> {
      const { data: session } = await api().auth.getSession()
      const me = session.session?.user.id
      const { data, error } = await api().from('saved_views').select('id, name, search, shared, user_id, maker_name').order('name')
      if (error) throw new Error(`Reading the saved views failed: ${error.code}`)
      return savedViewRows.parse(data).map(({ user_id: owner, maker_name: maker, ...view }) => ({ ...view, maker, mine: owner === me }))
    },
    async getViewBar() {
      // Row-level security gives the person their own bar only.
      const { data, error } = await api().from('view_bars').select('views').limit(1)
      if (error) throw new Error(`Reading the views bar failed: ${error.code}`)
      return viewBarRows.parse(data)[0]?.views
    },
    async setViewBar(views) {
      await callUseCase('orders', 'setViewBar', { views })
    },
    async saveView(view) {
      await callUseCase('orders', 'saveView', view)
    },
    async removeView(id) {
      await callUseCase('orders', 'removeView', { id })
    },
    listPrinterEntries: async () => printerEntries.parse(await callUseCase('settings', 'listPrinters', {})),
    async savePrinter(printer) {
      await callUseCase('settings', 'savePrinter', printer)
    },
    async removePrinter(id) {
      await callUseCase('settings', 'removePrinter', { id })
    },
    listRoutes: async () => routeBook.parse(await callUseCase('settings', 'listRoutes', {})),
    async changeRoutes(change) {
      const { kind, ...input } = change
      const action = { save: 'saveRoute', remove: 'removeRoute', stops: 'setRouteStops', dayDriver: 'setDayDriver', dayStop: 'moveStopForDay' }[kind]
      return savedRoute.parse(await callUseCase('settings', action, input)).id
    },
    listProducts: async () => productBook.parse(await callUseCase('settings', 'listProducts', {})),
    saveProduct: async (product) => z.object({ id: z.string() }).parse(await callUseCase('settings', 'saveProduct', product)).id,
    importProducts: async (table) => imported.parse(await callUseCase('settings', 'importProducts', { table })),
    async setProductPhoto(productId, photo) {
      await callUseCase('settings', 'setProductPhoto', photo ? { productId, large: await base64Of(photo.large), thumb: await base64Of(photo.thumb) } : { productId, remove: true })
    },
    productPhotoLinks: createPhotoLinks(),
    suggestAddresses: async (text, session, language) => suggestionsAnswer.parse(await callUseCase('settings', 'suggestAddresses', { text, session, language })),
    pickAddress: async (placeId, session, language) => pickAnswer.parse(await callUseCase('settings', 'pickAddress', { placeId, session, language })),
    checkAddress: async (lines) => checkAnswer.parse(await callUseCase('settings', 'checkAddress', { lines })),
    getClientSettings: async (clientId) => clientSettings.parse(await callUseCase('settings', 'clientSettings', { clientId })),
    async saveClientSettings(clientId, clientSigns) {
      await callUseCase('settings', 'saveClientSettings', { clientId, clientSigns })
    },
    seeAsCustomer: async (locationId) => z.object({ locationId: z.string(), locationName: z.string(), clientId: z.string(), clientName: z.string() }).parse(await callUseCase('settings', 'seeAsCustomer', { locationId })),
    async saveSigningChoices(clientId, locationId, signing) {
      await callUseCase('settings', 'saveSigningChoices', { clientId, locationId, signing })
    },
    readEventSettings: async (place) => eventLevelView.parse(await callUseCase('settings', 'readEventSettings', place)),
    async saveEventSettings(place, changes) {
      await callUseCase('settings', 'saveEventSettings', { place, changes })
    },
    async saveTellEveryone(place, everyone) {
      await callUseCase('settings', 'saveTellEveryone', { place, everyone })
    },
    async saveLocationSettings(locationId, own) {
      await callUseCase('settings', 'saveLocationSettings', { locationId, ...own })
    },
    listPriceLists: async () => priceListSummaries.parse(await callUseCase('settings', 'listPriceLists', {})),
    getPriceList: async (id) => priceListDetail.parse(await callUseCase('settings', 'priceListDetail', { id })),
    savePriceList: async (list) => z.object({ id: z.string() }).parse(await callUseCase('settings', 'savePriceList', list)).id,
    async removePriceList(id) {
      await callUseCase('settings', 'removePriceList', { id })
    },
    async setPrices(listId, changes) {
      await callUseCase('settings', 'setPrices', { listId, changes })
    },
    importPrices: async (listId, table) => z.object({ set: z.number(), removed: z.number(), same: z.number() }).parse(await callUseCase('settings', 'importPrices', { listId, table })),
    async assignPriceList(target, listId) {
      await callUseCase('settings', 'assignPriceList', { ...target, listId })
    },
    async listPhotoRequests() {
      const since = new Date(Date.now() - 86_400_000).toISOString()
      const { data, error } = await api().from('product_photo_requests').select('id, product_id, status, photo, created_at').in('status', ['waiting', 'applied', 'ready']).gte('created_at', since).order('created_at', { ascending: false })
      if (error) throw new Error(`Reading the photo requests failed: ${error.code}`)
      return photoRequestRows.parse(data).map((row) => ({ id: row.id, productId: row.product_id, status: row.status, ...(row.photo ? { photo: row.photo } : {}), createdAt: row.created_at }))
    },
    listenForPhotoRequests: (changed) => onRowsChanged('product_photo_requests', changed),
    generateProductPhoto: async (productId) => z.object({ requestId: z.string(), started: z.boolean() }).parse(await callUseCase('settings', 'generateProductPhoto', { productId })),
    async answerProductPhoto(requestId, answer) {
      await callUseCase('settings', 'answerProductPhoto', { requestId, answer })
    },
    productPhotos: (() => {
      const read = createProductPhotoReader()
      return () => read()
    })(),
    listRoles: async () => roleEntries.parse(await callUseCase('settings', 'listRoles', {})) as RoleEntry[],
    async changeRoles(change) {
      const { kind, ...input } = change
      const action = { save: 'saveRole', remove: 'removeRole', member: 'setMemberRole', location: 'setLocationRole' }[kind]
      return savedRoute.parse(await callUseCase('settings', action, input)).id
    },
    listClients: async () => clientSummaries.parse(await callUseCase('settings', 'listClients', {})),
    getClient: async (id) => clientDetail.parse(await callUseCase('settings', 'clientDetail', { id })),
    async changeClients(change) {
      const { kind, ...input } = change
      const action = { client: 'saveClient', location: 'saveLocation', invite: 'inviteCustomer', person: 'changeCustomer' }[kind]
      // A person's channels are kept after the person, by their own use case.
      const { channels, ...rest } = 'channels' in input ? input : { ...input, channels: undefined }
      const { id } = savedRoute.parse(await callUseCase('settings', action, rest))
      if (channels && !('remove' in rest && rest.remove)) await callUseCase('settings', 'setPersonChannels', { id, channels })
      return id
    },
    async setBrandImage(kind, file) {
      await callUseCase('settings', 'setBrandImage', { kind, data: await base64Of(file) })
    },
    brandImageUrl: (path) => api().storage.from('brand').getPublicUrl(path).data.publicUrl,
    brandFromWebsite: async (website) => siteBrand.parse(await callUseCase('settings', 'readBrandFromWebsite', { website })),
  }
}

const hexColor = z.string().regex(/^#[0-9a-f]{6}$/)
const siteImage = z.object({ data: z.string().min(1), type: z.enum(['png', 'jpeg', 'webp', 'gif', 'svg', 'ico']) })
const siteBrand: z.ZodType<SiteBrand> = z.object({
  website: z.string(),
  name: z.string().optional(),
  colors: z.object({ primary: hexColor.optional(), secondary: hexColor.optional(), background: hexColor.optional() }),
  logo: siteImage.optional(),
  logoDark: siteImage.optional(),
  icon: siteImage.optional(),
})
