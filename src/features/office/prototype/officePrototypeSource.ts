import { cancelReason, correctionReason, usualOtherRules } from '@core/actionReasons'
import { type SigningChoices, usualSigning } from '@core/signing'
import { siteAddress, type SiteBrand } from '@core/brandFromSite'
import { exportName, invoiceCsv, orderCsv, viewExportName } from '@core/invoiceExport'
import { daysOf, type OrderSearch, PAGE_SIZE, type SearchPayment } from '@core/orderSearch'
import { summarizeSentOrder } from '@core/ordering'
import { cancelByBusiness, cancelOrder, keepOrder } from '@core/cancelRequest'
import { assertSeen } from '@core/chefChanges'
import { rangesToFix } from '@core/delivery'
import type { CorrectionMethod } from '@core/order'
import { RefusedError } from '@core/orderInput'
import { type Permission, type ReadyRole, readyRoles } from '@core/permissions'
import { type BrandImage, planChange, type SettingValues } from '@core/settings'
import { moveDelivery } from '@core/deliveryMove'
import { assertInvoiceable, canBeIssued } from '@core/invoicing'
import { addOfficeLine } from '@core/officeLines'
import type { EventChain, EventValue, Level } from '@core/events'
import type { ChefEvent } from '@core/notifications'
import { editLine, orderHasChanges } from '@core/orderChanges'
import type { IsoDate } from '@core/ordering'
import { agingOrder, agingTotals, balanceOf, isTerms, paymentDefaults, paymentSettingsOf } from '@core/payments'

import { pause, PrototypeNetworkError, prototypeBrand, prototypeOfficePerson, prototypeTimeZone, todayInMiami } from '@/prototype/common'
import type { DatasetId } from '@/prototype/fixtures'
import { createOrderBook } from '@/prototype/orderBook'
import type { OfficeRequest, PastOrder, PastOrderLine } from '@/shared/orderTypes'
import type { OfficeLineEdit, OfficeNewLine } from '../model/lines'
import type { OfficeSource } from '../data/source'
import type { ClientChange, ClientDetail } from '../model/clients'
import type { RoleChange } from '../model/roles'
import type { RouteBook, RouteChange } from '../model/routes'
import type { SavedView, SavedViewChange } from '../model/savedViews'
import type { ExportTarget } from '../model/exports'
import type { Member, MemberChange, NewMember, PrinterEdit, PrinterEntry } from '../model/settings'
import type { OfficeOrder } from '../model'
import type { BillingContact, ClientPaymentsChange } from '../model/payments'
import { prototypeAddresses, prototypeCheck } from './prototypeAddresses'
import { prototypeInvoice } from './prototypeInvoice'
import { createPrototypePayments, type DemoInvoice } from './prototypePayments'
import type { LocationMoney } from '@core/payments'
import { createPrototypeStatements } from './prototypeStatements'
import { createPrototypePrices } from './prototypePrices'
import { createPrototypeProducts } from './prototypeProducts'

/** A line the office added and took back to zero leaves the order. */
const stillThere = (line: { quantity: number; added?: unknown }) => line.quantity > 0 || line.added === undefined

export interface OfficePrototypeOptions {
  /** Read on every call, so the connection can be switched off while a screen is open. */
  isOffline: () => boolean
  /** After the office confirms, changes or sets anything, so the chef's screens in this tab read it again. */
  onSaved?: () => void
}

/**
 * The office's screens on invented data, through the order book the ordering
 * prototype shares: an order a chef sends appears here, and a confirmation made
 * here shows in the chef's history. Local and staging builds only.
 */
/** Whether an order meets More filters, as the server's search decides it. */
function meetsMoreFilters(order: OfficeOrder, search: OrderSearch): boolean {
  const lastDigits = order.invoiceNumber ? Number(/(\d{1,18})\D*$/.exec(order.invoiceNumber)?.[1]) : undefined
  if ((search.invoiceFrom !== undefined || search.invoiceTo !== undefined) && (lastDigits === undefined || Number.isNaN(lastDigits))) return false
  if (search.invoiceFrom !== undefined && lastDigits !== undefined && lastDigits < search.invoiceFrom) return false
  if (search.invoiceTo !== undefined && lastDigits !== undefined && lastDigits > search.invoiceTo) return false
  const total = summarizeSentOrder(order).total
  if (search.totalMin !== undefined && total < search.totalMin) return false
  if (search.totalMax !== undefined && total > search.totalMax) return false
  const has = (text: string, part: string) => text.toLocaleLowerCase().includes(part.toLocaleLowerCase())
  const still = order.lines.filter((line) => line.quantity > 0)
  if (search.product && !still.some((line) => has(line.name.en, search.product ?? '') || has(line.name.es, search.product ?? ''))) return false
  if (search.sentBy && !has(order.placedBy.name, search.sentBy)) return false
  const holds = {
    noPrice: still.some((line) => line.unitPrice === null),
    request: order.requests.some((request) => request.quantity > 0),
    note: order.note.trim() !== '',
    changed: order.moved !== undefined || orderHasChanges(order),
    needsLook: order.look !== undefined && order.look.handledAt === undefined,
  }
  if (search.payment && !paymentMeets(order, search.payment)) return false
  return (search.has ?? []).every((item) => holds[item])
}

/** Whether an order's invoice is in one of the payment states asked, as the server's search decides it. */
function paymentMeets(order: OfficeOrder, wanted: readonly SearchPayment[]): boolean {
  const payment = order.payment
  if (!payment) return false
  return wanted.includes(payment.status) || (wanted.includes('overdue') && payment.daysOverdue > 0)
}

/** Whether an order's day of the kind asked (delivery, placed, invoiced) is in the days. */
function dayIn(order: { deliveryDate: string; sentAt: string; confirmedAt?: string }, kind: 'ordered' | 'invoiced' | undefined, days: { from?: string; to?: string }): boolean {
  const day = kind === 'ordered' ? order.sentAt.slice(0, 10) : kind === 'invoiced' ? order.confirmedAt?.slice(0, 10) : order.deliveryDate
  if (!days.from && !days.to) return true
  return day !== undefined && (!days.from || day >= days.from) && (!days.to || day <= days.to)
}

export function createOfficePrototypeSource(
  datasetId: DatasetId,
  options: OfficePrototypeOptions,
  storage?: Pick<Storage, 'getItem' | 'setItem'>,
): OfficeSource & { locationMoney(locationId: string): LocationMoney | null } {
  const today = todayInMiami()
  const book = createOrderBook(datasetId, today, storage ?? globalThis.localStorage)
  const products = createPrototypeProducts(book.dataset.catalog)
  const locations = new Map(book.dataset.officeLocations.map((location) => [location.id, location]))

  /**
   * The order's issued invoice as the demo's ledger keeps it: invoiced once every line has a price,
   * voided while it is being corrected, numbered apart from the order as an invoice series is, and
   * dated the day it was confirmed. The client's name stands for its id.
   */
  function demoInvoiceOf(order: PastOrder): DemoInvoice | undefined {
    const location = locations.get(order.locationId)
    if (!location || !canBeIssued(order) || order.correcting !== undefined) return undefined
    return {
      id: `invoice-${order.reference}`,
      number: String(Number(order.reference) + 1000),
      date: order.confirmedAt?.slice(0, 10) ?? order.deliveryDate,
      clientId: location.clientName,
      clientName: location.clientName,
      locationId: location.id,
      locationName: location.name,
      totalCents: summarizeSentOrder(order).total,
      lines: order.lines
        .filter((line): line is typeof line & { unitPrice: number } => line.unitPrice !== null && line.quantity > 0)
        .map((line) => ({ itemId: `${order.reference}:${line.productId}`, lineOf: line.productId, description: line.name.en, unit: line.unit.en, quantity: line.quantity, unitPriceCents: line.unitPrice })),
      delivered: order.status === 'delivered',
    }
  }
  // A client's own payment settings and billing contacts, by its id; the ledger knows a client by its name.
  const ownPayments = new Map<string, ClientPaymentsChange>()
  const billingContacts = new Map<string, BillingContact[]>()
  const businessTerms = () => (isTerms(settings['payments.terms']) ? settings['payments.terms'] : paymentDefaults.terms)
  const termsOfName = (clientName: string) => {
    const id = clientBook.find((entry) => entry.client.name === clientName)?.client.id
    const own = id ? ownPayments.get(id)?.terms : undefined
    return typeof own === 'number' ? own : businessTerms()
  }
  const payments = createPrototypePayments(today, () => book.allOrders().flatMap((order) => demoInvoiceOf(order) ?? []), termsOfName)
  /** The ledger's name for a client: screens that read clients give its id, the order screens its name. */
  const ledgerKey = (clientId: string) => clientBook.find((entry) => entry.client.id === clientId)?.client.name ?? clientId
  const statements = createPrototypeStatements(today, payments, (clientId) =>
    (billingContacts.get(clientId) ?? []).filter((contact) => contact.receivesStatements).map((contact) => contact.email),
  )

  function withLocation(order: PastOrder): OfficeOrder {
    const location = locations.get(order.locationId)
    if (!location) throw new Error(`Prototype order ${order.reference} names an unknown location.`)
    const invoice = demoInvoiceOf(order)
    return { ...order, location, invoiced: invoice !== undefined, ...(invoice ? { invoiceNumber: invoice.number, payment: payments.of(invoice) } : {}) }
  }

  // What the use case will do: confirm only what the office has seen. Confirming again is harmless.
  function confirm(reference: string, revision: number): OfficeOrder {
    const current = book.allOrders().find((item) => item.reference === reference)
    if (current?.status === 'sent') {
      assertSeen(current, revision)
      assertInvoiceable(current)
    }
    const { order } = book.confirm(reference)
    options.onSaved?.()
    return withLocation(order)
  }

  // What the use case will do: apply the shared rule to the stored order, never to the screen's copy.
  function changeLine(reference: string, revision: number, edit: OfficeLineEdit): OfficeOrder {
    const order = book.allOrders().find((item) => item.reference === reference)
    if (!order) throw new Error(`No order ${reference} in the prototype.`)
    assertSeen(order, revision)
    const at = new Date().toISOString()
    const { target, savePriceForClient, ...change } = edit
    let revised: PastOrder
    if (target.kind === 'product') {
      const line = order.lines.find((item) => item.productId === target.productId)
      if (!line) throw new Error(`Order ${reference} has no product ${target.productId}.`)
      revised = {
        ...order,
        lines: order.lines.map((item) => (item === line ? editLine(order, item, change, at) : item)).filter(stillThere),
      }
      if (savePriceForClient && change.unitPrice !== undefined) {
        book.savePrice(withLocation(order).location.clientName, target.productId, change.unitPrice)
      }
    } else {
      const request = order.requests.find((item) => item.id === target.requestId)
      if (!request) throw new Error(`Order ${reference} has no request ${target.requestId}.`)
      revised = {
        ...order,
        requests: order.requests.map((item) => (item === request ? editLine(order, item, change, at) : item)).filter(stillThere),
      }
    }
    return saved({ ...revised, revision: order.revision + 1 })
  }

  // What the use case will do: the price is the business's, read here; the office may set only one that is missing.
  function add(reference: string, revision: number, { product, quantity, unitPrice, savePriceForClient, substitutes }: OfficeNewLine): OfficeOrder {
    const order = book.allOrders().find((item) => item.reference === reference)
    if (!order) throw new Error(`No order ${reference} in the prototype.`)
    assertSeen(order, revision)
    const { clientName } = withLocation(order).location
    let line: PastOrderLine | undefined
    let request: OfficeRequest | undefined
    if (product.kind === 'catalog') {
      const found = book.catalogFor(clientName).products.find((item) => item.id === product.productId)
      if (!found) throw new Error(`The business does not list the product ${product.productId}.`)
      if (found.unitPrice !== null && unitPrice !== undefined) throw new Error('This product already has the business’s price.')
      line = { productId: found.id, name: found.name, unit: found.unit, unitPrice: found.unitPrice ?? unitPrice ?? null, quantity }
    } else {
      request = { id: crypto.randomUUID(), text: product.name, quantity, ...(unitPrice === undefined ? {} : { unitPrice }) }
    }
    const added = addOfficeLine<PastOrderLine, OfficeRequest, PastOrder>(order, { line, request, quantity, substitutes }, new Date().toISOString())
    if (product.kind === 'catalog' && savePriceForClient && unitPrice !== undefined) book.savePrice(clientName, product.productId, unitPrice)
    return saved({ ...added, revision: order.revision + 1 })
  }

  function answer(reference: string, revision: number, cancel: boolean): OfficeOrder {
    const order = book.allOrders().find((item) => item.reference === reference)
    if (!order) throw new Error(`No order ${reference} in the prototype.`)
    assertSeen(order, revision)
    return saved(cancel ? cancelOrder(order) : keepOrder(order, new Date().toISOString()))
  }

  function cancelItself(reference: string, revision: number, reason?: string): OfficeOrder {
    const order = book.allOrders().find((item) => item.reference === reference)
    if (!order) throw new Error(`No order ${reference} in the prototype.`)
    assertSeen(order, revision)
    return saved(cancelByBusiness(order, reason))
  }

  function move(reference: string, revision: number, day: IsoDate): OfficeOrder {
    const order = book.allOrders().find((item) => item.reference === reference)
    if (!order) throw new Error(`No order ${reference} in the prototype.`)
    assertSeen(order, revision)
    return saved(moveDelivery(order, day, { today, deliveryWeekdays: book.dataset.deliveryWeekdays, at: new Date().toISOString() }))
  }

  function correctIt(reference: string, revision: number, reason: string, method: CorrectionMethod = 'void_and_replace', cancel = false): OfficeOrder {
    const order = book.allOrders().find((item) => item.reference === reference)
    if (!order) throw new Error(`No order ${reference} in the prototype.`)
    if (order.correcting || (cancel && order.status === 'canceled')) return withLocation(order)
    assertSeen(order, revision)
    if (cancel) {
      const gone: PastOrder = { ...order, status: 'canceled', cancelReason: reason, invoiceVoided: true, revision: order.revision + 1 }
      delete gone.invoice
      return saved(gone)
    }
    // Back to be invoiced, as the server does: a delivered order stays delivered.
    const back: PastOrder = {
      ...order,
      status: order.status === 'delivered' ? 'delivered' : 'sent',
      correcting: { invoiceId: `invoice-${reference}`, number: reference, method, reason },
      invoiceVoided: order.invoiceVoided === true || method === 'void_and_replace',
      revision: order.revision + 1,
    }
    delete back.confirmedAt
    delete back.undoUntil
    return saved(back)
  }

  function saved(order: PastOrder): OfficeOrder {
    book.revise(order)
    options.onSaved?.()
    return withLocation(order)
  }

  // The business's settings for this tab: a name and the delivery days set, the first invoice number not yet, so the setup card shows.
  let settings: SettingValues['business'] = {
    'business.name': prototypeBrand().name,
    'business.address': ['1450 NW 14th St', 'Miami, FL 33125'],
    'business.phone': '+13055550100',
    'business.email': prototypeOfficePerson.email,
    'deliveries.weekdays': [...book.dataset.deliveryWeekdays],
    'invoices.waitMinutes': 2,
    'orders.nextNumber': 1115,
  }

  // The office's people and printers for this tab. Settings and the Print screen share the printers.
  let members: Member[] = [
    { id: 'luis', name: prototypeOfficePerson.name, email: prototypeOfficePerson.email, roleId: 'role-admin', channels: ['email', 'push'], you: true },
    { id: 'marco', name: 'Marco Díaz', email: 'marco@mercado.example.com', phone: '+13055550144', roleId: 'role-driver', channels: ['email', 'push', 'sms'], you: false },
  ]
  // Two invented routes over the demo's kitchens; the rest are on no route, as a new business's would be.
  const kitchens = book.dataset.officeLocations
  let routeBook: RouteBook = {
    routes: [
      { id: 'north', name: 'North', driverId: 'marco', stops: kitchens.slice(0, 2).map((location) => location.id) },
      { id: 'south', name: 'South', driverId: 'luis', stops: kitchens.slice(2, 4).map((location) => location.id) },
    ],
    dayDrivers: [],
    dayStops: [],
    drivers: [],
    locations: kitchens.map((location) => ({ id: location.id, name: location.name, clientName: location.clientName })),
  }
  // What the use cases do: one route per kitchen, names unique, a day's change replaced or taken back.
  function changeRoutes(change: RouteChange): string | undefined {
    if (change.kind === 'save') {
      const name = change.name.trim()
      if (routeBook.routes.some((route) => route.id !== change.id && route.name.toLowerCase() === name.toLowerCase())) throw new RefusedError('invalid', 'name_taken')
      const id = change.id ?? crypto.randomUUID()
      const before = routeBook.routes.find((route) => route.id === id)
      routeBook = { ...routeBook, routes: [...routeBook.routes.filter((route) => route.id !== id), { id, name, driverId: change.driverId, stops: before?.stops ?? [] }].sort((a, b) => a.name.localeCompare(b.name)) }
      return id
    }
    if (change.kind === 'remove') {
      routeBook = { ...routeBook, routes: routeBook.routes.filter((route) => route.id !== change.id), dayDrivers: routeBook.dayDrivers.filter((row) => row.routeId !== change.id), dayStops: routeBook.dayStops.filter((row) => row.routeId !== change.id) }
    } else if (change.kind === 'stops') {
      const wanted = [...new Set(change.locations)]
      routeBook = { ...routeBook, routes: routeBook.routes.map((route) => (route.id === change.id ? { ...route, stops: wanted } : { ...route, stops: route.stops.filter((stop) => !wanted.includes(stop)) })) }
    } else if (change.kind === 'dayDriver') {
      const others = routeBook.dayDrivers.filter((row) => !(row.routeId === change.routeId && row.day === change.day))
      routeBook = { ...routeBook, dayDrivers: change.driverId ? [...others, { routeId: change.routeId, day: change.day, driverId: change.driverId }] : others }
    } else {
      const others = routeBook.dayStops.filter((row) => !(row.locationId === change.locationId && row.day === change.day))
      routeBook = { ...routeBook, dayStops: change.routeId ? [...others, { locationId: change.locationId, day: change.day, routeId: change.routeId }] : others }
    }
    return undefined
  }
  // A demo client's and its locations' own settings, kept in this tab.
  /** Each level's own event answers, by 'business', a client's id or a location's; and its own "tell everyone". */
  const ownEvents = new Map<string, EventValue[]>()
  const ownEveryone = new Map<string, boolean>()
  function eventLevels(place: { clientId?: string; locationId?: string }): { level: Level; id: string }[] {
    const clientId = place.clientId ?? clientBook.find((entry) => entry.locations.some((location) => location.id === place.locationId))?.client.id
    if ((place.clientId || place.locationId) && !clientId) throw new RefusedError('not_allowed')
    return [{ level: 'business', id: 'business' }, ...(clientId ? [{ level: 'client' as const, id: clientId }] : []), ...(place.locationId ? [{ level: 'location' as const, id: place.locationId }] : [])]
  }
  const ownSettings = { clients: new Map<string, boolean>(), seesChanges: new Map<string, boolean>(), everyone: new Map<string, boolean>(), tellSigner: new Map<string, boolean>(), allowances: new Map<string, Partial<Record<ChefEvent, boolean>>>(), signing: new Map<string, SigningChoices>() }
  const clientNamesOf = () => [...new Set(kitchens.map((location) => location.clientName))]
  // The demo's price lists: one, priced from the first client's catalog, used by every client.
  const firstCatalog = clientNamesOf().length > 0 ? book.catalogFor(clientNamesOf()[0] ?? '').products : []
  const prices = createPrototypePrices(
    Object.fromEntries(firstCatalog.flatMap((product) => (product.unitPrice === null ? [] : [[product.id, product.unitPrice]]))),
    () => products.book().products,
    () => clientBook,
  )
  // The demo's clients, made from its locations: each client's name once, its locations under it, one person each.
  const clientNames = [...new Set(kitchens.map((location) => location.clientName))]
  let clientBook: ClientDetail[] = clientNames.map((clientName, index) => {
    const id = `client-${index + 1}`
    const locations = kitchens.filter((location) => location.clientName === clientName)
    return {
      client: { id, name: clientName, billingAddress: [], language: null, active: true },
      locations: locations.map((location) => ({ id: location.id, name: location.name, address: [], active: true, ...(location.phone ? { phone: location.phone } : {}), notify: [] })),
      people: [{ id: `${id}-person`, name: index === 0 ? 'Ana Ruiz' : 'Sam Lee', email: `orders${index + 1}@client.example.com`, language: 'es', channels: ['email', 'push'], all: true, locations: [], roleId: 'role-customer', locationRoles: {} }],
    }
  })
  /** What the use cases do: names unique, a person somewhere, one place per person. */
  function changeClients(change: ClientChange): string | undefined {
    const named = (name: string, others: { id: string; name: string }[], id?: string) => {
      if (others.some((item) => item.id !== id && item.name.toLowerCase() === name.trim().toLowerCase())) throw new RefusedError('invalid', 'name_taken')
    }
    if (change.kind === 'client') {
      named(change.name, clientBook.map((entry) => entry.client), change.id)
      const id = change.id ?? crypto.randomUUID()
      const client = { id, name: change.name.trim(), billingAddress: change.billingAddress.filter(Boolean), billingPlace: change.billingPlace ? { ...change.billingPlace } : null, language: change.language, active: change.active }
      const before = clientBook.find((entry) => entry.client.id === id)
      clientBook = before ? clientBook.map((entry) => (entry.client.id === id ? { ...entry, client } : entry)) : [...clientBook, { client, locations: [], people: [] }]
      return id
    }
    if (change.kind === 'location') {
      const entry = clientBook.find((item) => item.client.id === change.clientId)
      if (!entry) throw new RefusedError('not_allowed')
      named(change.name, entry.locations, change.id)
      const id = change.id ?? crypto.randomUUID()
      const location = { id, name: change.name.trim(), address: change.address.filter(Boolean), addressPlace: change.addressPlace ? { ...change.addressPlace } : null, active: change.active, ...(change.phone ? { phone: change.phone } : {}), ...(change.email ? { email: change.email } : {}), notify: change.notify }
      entry.locations = [...entry.locations.filter((item) => item.id !== id), location].sort((a, b) => a.name.localeCompare(b.name))
      return id
    }
    if (change.kind === 'invite') {
      if (!change.all && change.locations.length === 0) throw new RefusedError('invalid')
      const entry = clientBook.find((item) => item.client.id === change.clientId)
      if (!entry) throw new RefusedError('not_allowed')
      const email = change.email.trim().toLowerCase()
      if (clientBook.some((item) => item !== entry && item.people.some((person) => person.email === email)) || members.some((member) => member.email === email)) throw new RefusedError('invalid', 'already_member')
      const known = entry.people.find((person) => person.email === email)
      if (known) return known.id
      const id = crypto.randomUUID()
      entry.people = [...entry.people, { id, name: change.name.trim(), email, ...(change.phone ? { phone: change.phone } : {}), language: change.language, channels: change.channels, all: change.all, locations: change.locations, roleId: 'role-customer', locationRoles: {} }]
      return id
    }
    if (!change.remove && !change.all && change.locations.length === 0) throw new RefusedError('invalid')
    for (const entry of clientBook) {
      entry.people = change.remove
        ? entry.people.filter((person) => person.id !== change.id)
        : entry.people.map((person) => (person.id === change.id ? { ...person, name: change.name.trim(), ...(change.phone ? { phone: change.phone } : {}), all: change.all, locations: change.locations, channels: change.channels ?? person.channels } : person))
    }
    return undefined
  }
  // The five ready-made roles, as every business starts; the demo's own changes stay in this tab.
  let roles: { id: string; ready?: ReadyRole; name?: string; description?: string; permissions: Permission[] }[] = (Object.keys(readyRoles) as ReadyRole[]).map((ready) => ({ id: `role-${ready}`, ready, permissions: [...readyRoles[ready]] }))
  const holders = () => [...members.map((member) => member.roleId), ...clientBook.flatMap((entry) => entry.people.flatMap((person) => [person.roleId, ...Object.values(person.locationRoles)]))]
  /** What the use cases do: names unique, a role someone holds stays, someone keeps People and roles. */
  function changeRoles(change: RoleChange): string | undefined {
    const managers = () => members.filter((member) => roles.find((role) => role.id === member.roleId)?.permissions.includes('team.manage')).length
    if (change.kind === 'save') {
      if (change.name && roles.some((role) => role.id !== change.id && role.name?.toLowerCase() === change.name?.trim().toLowerCase())) throw new RefusedError('invalid', 'name_taken')
      const id = change.id ?? crypto.randomUUID()
      const before = roles.find((role) => role.id === id)
      const rest: (typeof roles)[number] = { ...(before ?? { id, permissions: [] }) }
      delete rest.description
      // Administrador may do everything, whatever was sent.
      const permissions = before?.ready === 'admin' ? before.permissions : [...new Set(change.permissions)]
      const after = { ...rest, id, ...(change.name ? { name: change.name.trim() } : {}), ...(change.description?.trim() ? { description: change.description.trim() } : {}), permissions }
      const kept = roles
      roles = before ? roles.map((role) => (role.id === id ? after : role)) : [...roles, after]
      if (managers() === 0) {
        roles = kept
        throw new RefusedError('last_manager')
      }
      return id
    }
    if (change.kind === 'remove') {
      if (holders().includes(change.id)) throw new RefusedError('in_use')
      if (roles.find((role) => role.id === change.id)?.ready) throw new RefusedError('not_allowed')
      roles = roles.filter((role) => role.id !== change.id)
      return undefined
    }
    if (change.kind === 'member') {
      const before = members
      members = members.map((member) => (member.id === change.memberId ? { ...member, roleId: change.roleId } : member))
      for (const entry of clientBook) entry.people = entry.people.map((person) => (person.id === change.memberId ? { ...person, roleId: change.roleId } : person))
      if (managers() === 0) {
        members = before
        throw new RefusedError('last_manager')
      }
      return undefined
    }
    for (const entry of clientBook) {
      entry.people = entry.people.map((person) => {
        if (person.id !== change.memberId) return person
        const locationRoles = { ...person.locationRoles }
        if (change.roleId) locationRoles[change.locationId] = change.roleId
        else delete locationRoles[change.locationId]
        return { ...person, locationRoles }
      })
    }
    return undefined
  }
  let printers: PrinterEntry[] = [
    { id: 'front', name: 'Front office', email: 'front@print.example.com', isDefault: true },
    { id: 'warehouse', name: 'Warehouse', email: 'warehouse@print.example.com', isDefault: false },
  ]

  // What the use cases will do: one place each, someone always keeps People and roles, one default printer.
  function invite(member: NewMember) {
    const email = member.email.trim().toLowerCase()
    const known = members.find((item) => item.email === email)
    if (known) return known.id
    const id = crypto.randomUUID()
    members = [...members, { id, name: member.name.trim(), email, ...(member.phone ? { phone: member.phone } : {}), roleId: member.roleId, channels: member.channels, you: false }]
    return id
  }
  function changeMember(change: MemberChange) {
    const before = members
    members = change.remove
      ? members.filter((item) => item.id !== change.id)
      : members.map((item) => (item.id === change.id ? { ...item, name: change.name.trim(), roleId: change.roleId ?? item.roleId, channels: change.channels ?? item.channels, ...(change.phone ? { phone: change.phone } : {}) } : item))
    const keepers = members.filter((member) => roles.find((role) => role.id === member.roleId)?.permissions.includes('team.manage'))
    if (keepers.length === 0) {
      members = before
      throw new RefusedError('last_manager')
    }
  }
  function savePrinter(edit: PrinterEdit) {
    const isDefault = edit.isDefault || printers.filter((item) => item.id !== edit.id).length === 0
    const kept = { id: edit.id ?? crypto.randomUUID(), name: edit.name.trim(), email: edit.email.trim(), isDefault }
    printers = [...printers.filter((item) => item.id !== kept.id).map((item) => (isDefault ? { ...item, isDefault: false } : item)), kept].sort((a, b) => a.name.localeCompare(b.name))
  }

  // Brand images for this tab, shown from the file itself.
  const brandImages = new Map<string, string>()
  async function keepBrandImage(kind: BrandImage, file: File) {
    if (file.size > 1_048_576) throw new RefusedError('invalid', 'too_large')
    if (kind === 'icon' && file.type !== 'image/png') throw new RefusedError('invalid', 'icon_png')
    const path = `demo/${kind}-${crypto.randomUUID()}`
    brandImages.set(path, URL.createObjectURL(file))
    settings = { ...settings, [`brand.${kind}`]: path }
  }

  // A printer taken out of use; if it was the default, the first left becomes it.
  function removePrinter(id: string) {
    const left = printers.filter((item) => item.id !== id)
    printers = left.some((item) => item.isDefault) ? left : left.map((item, index) => (index === 0 ? { ...item, isDefault: true } : item))
  }

  // What the use case will do: every change through the one settings module, all or nothing.
  function changeSettings(changes: { key: string; value: unknown }[], confirmed: boolean) {
    let current: SettingValues = { business: { ...settings } }
    for (const change of changes) {
      const plan = planChange(current, change as Parameters<typeof planChange>[1], 'admin')
      if (!plan.ok) throw new RefusedError(plan.refusal === 'not_allowed' ? 'not_allowed' : 'invalid', plan.refusal)
      if (plan.confirm && !confirmed) throw new RefusedError('needs_confirmation')
      current = { business: { ...current.business, [plan.key]: plan.to } }
    }
    settings = current.business
  }

  // Saved views for this tab: all the demo person's own, by name; a name once, whatever its case.
  let savedViews: SavedView[] = []
  function saveView(view: SavedViewChange) {
    const name = view.name.trim()
    const others = savedViews.filter((item) => item.id !== view.id)
    if (others.some((item) => item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) throw new RefusedError('in_use')
    if (others.length === savedViews.length && savedViews.length >= 30) throw new RefusedError('too_many')
    savedViews = [...others, { ...view, name, mine: true, maker: '' }].sort((a, b) => a.name.localeCompare(b.name))
  }
  let viewBar: string[] | undefined

  /** Every order a search finds, in its order. */
  function searchAll(search: OrderSearch, today: IsoDate): OfficeOrder[] {
    const days = daysOf(search, today)
    const words = search.words?.toLocaleLowerCase()
    const clientPlaces = search.clientId ? new Set(clientBook.find((entry) => entry.client.id === search.clientId)?.locations.map((place) => place.id) ?? []) : undefined
    const found = book
      .allOrders()
      .map(withLocation)
      .filter(
        (order) =>
          dayIn(order, search.dateOf, days) &&
          (search.statuses.length === 0 || search.statuses.includes(order.status)) &&
          (!search.locationId || order.location.id === search.locationId) &&
          (!search.orderNumber || order.reference === search.orderNumber) &&
          (!search.invoiceNumber || order.invoiceNumber === search.invoiceNumber) &&
          meetsMoreFilters(order, search) &&
          (!clientPlaces || clientPlaces.has(order.location.id)) &&
          (!words || order.reference.startsWith(words) || `${order.location.name} ${order.location.clientName}`.toLocaleLowerCase().includes(words)),
      )
    const key = (order: OfficeOrder) => (search.sort === 'sent' ? order.sentAt : search.sort === 'reference' ? order.reference.padStart(12, '0') : search.sort === 'client' ? order.location.clientName.toLocaleLowerCase() : order.deliveryDate)
    return found.sort((a, b) => (search.descending ? -1 : 1) * key(a).localeCompare(key(b)) || b.sentAt.localeCompare(a.sentAt))
  }

  /** The orders an export takes, up to 500 as the real one does. */
  function ordersOf(target: ExportTarget, today: IsoDate): OfficeOrder[] {
    if ('search' in target) return searchAll(target.search, today).slice(0, 500)
    const all = new Map(book.allOrders().map(withLocation).map((order) => [order.reference, order]))
    return target.references.slice(0, 500).flatMap((reference) => all.get(reference) ?? [])
  }

  function fileName(target: ExportTarget, today: IsoDate, what: 'invoices' | 'orders'): string {
    if (!('search' in target)) return `${viewExportName(target.view, today, what)}.csv`
    const days = daysOf(target.search, today)
    return `${exportName(days.from, days.to, today, what)}.csv`
  }

  function saveFile(text: string, name: string) {
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'text/csv' })), download: name })
    link.click()
  }

  async function call<T>(work: () => T, ms?: number): Promise<T> {
    await pause(ms)
    if (options.isOffline()) throw new PrototypeNetworkError()
    return structuredClone(work())
  }

  return {
    /** The customer's screens read a location's money here, as the database answers them: only when its people may see it. */
    locationMoney(locationId: string): LocationMoney | null {
      const location = locations.get(locationId)
      const clientId = clientBook.find((entry) => entry.client.name === location?.clientName)?.client.id
      const own = clientId ? ownPayments.get(clientId)?.customersSee : undefined
      if (!location || !(typeof own === 'boolean' ? own : settings['payments.customersSee'] === true)) return null
      const invoices = book.allOrders().flatMap((order) => (order.locationId === locationId ? (demoInvoiceOf(order) ?? []) : []))
      const standing = invoices.map((invoice) => {
        const { status, owedCents, dueOn, daysOverdue } = payments.of(invoice)
        return { reference: invoice.id.replace('invoice-', ''), status, owedCents, dueOn, daysOverdue }
      })
      return {
        owedCents: standing.reduce((sum, invoice) => sum + invoice.owedCents, 0),
        overdueCents: standing.filter((invoice) => invoice.daysOverdue > 0).reduce((sum, invoice) => sum + invoice.owedCents, 0),
        invoices: standing,
      }
    },
    key: `office-prototype-${datasetId}`,
    getSession: () => call(() => ({ brand: prototypeBrand(), person: prototypeOfficePerson, today, timeZone: prototypeTimeZone, deliveryWeekdays: book.dataset.deliveryWeekdays, permissions: [...readyRoles.admin], correctionMethod: 'ask', actionReasons: {} })),
    listOrders: () => call(() => book.allOrders().map(withLocation)),
    // The demo saves spreadsheets of its invented orders and their invoices; it keeps no PDFs to put in a ZIP.
    exportInvoices: (kind, target, today, words) =>
      call(() => {
        if (kind === 'pdfs') return 0
        const invoiced = ordersOf(target, today).filter((order) => order.status === 'confirmed' || order.status === 'delivered')
        if (invoiced.length === 0) return 0
        saveFile(invoiceCsv(invoiced.map((order) => ({ number: order.invoiceNumber ?? order.reference, date: order.deliveryDate, deliveryDate: order.deliveryDate, client: order.location.clientName, location: order.location.name, reference: order.reference, totalCents: summarizeSentOrder(order).total, status: 'issued' as const, ...(order.payment ? { payment: order.payment } : {}) })), words), fileName(target, today, 'invoices'))
        return invoiced.length
      }, 400),
    exportOrders: (target, today, words) =>
      call(() => {
        const orders = ordersOf(target, today)
        if (orders.length === 0) return 0
        const rows = orders.map((order) => {
          const summary = summarizeSentOrder(order)
          return { reference: order.reference, sentDay: order.sentAt.slice(0, 10), deliveryDate: order.deliveryDate, client: order.location.clientName, location: order.location.name, status: order.status, ...(order.invoiceNumber ? { invoiceNumber: order.invoiceNumber } : {}), products: summary.productCount, totalCents: summary.total, unpriced: summary.unpricedCount, sentBy: order.placedBy.name }
        })
        saveFile(orderCsv(rows, words), fileName(target, today, 'orders'))
        return rows.length
      }, 400),
    searchOrders: (search, today, page) =>
      call(() => {
        const found = searchAll(search, today)
        return { orders: found.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE), matches: found.length }
      }),
    listSavedViews: () => call(() => savedViews),
    saveView: (view) => call(() => saveView(view), 400),
    removeView: (id) => call(() => void (savedViews = savedViews.filter((item) => item.id !== id)), 400),
    getViewBar: () => call(() => viewBar),
    setViewBar: (views) => call(() => void (viewBar = [...views]), 300),
    // The demo's orders change only here, and it says so itself.
    listenForOrders: () => () => undefined,
    confirmOrder: (reference, revision) => call(() => confirm(reference, revision), 500),
    undoConfirm: (reference) =>
      call(() => {
        const { order } = book.undoConfirm(reference)
        options.onSaved?.()
        return withLocation(order)
      }, 400),
    editLine: (reference, revision, edit) => call(() => changeLine(reference, revision, edit), 400),
    addLine: (reference, revision, line) => call(() => add(reference, revision, line), 400),
    answerCancel: (reference, revision, cancel) => call(() => answer(reference, revision, cancel), 400),
    cancelOrder: (reference, revision, pick) => call(() => cancelItself(reference, revision, cancelReason(pick, usualOtherRules)), 400),
    correctInvoice: (reference, revision, pick, method, cancel) => call(() => correctIt(reference, revision, correctionReason(pick, usualOtherRules, 'en'), method, cancel), 400),
    moveDelivery: (reference, revision, day) => call(() => move(reference, revision, day), 400),
    // The demo's deliveries leave nothing to look at: marking it handled changes nothing.
    handleLook: (reference) =>
      call(() => {
        const order = book.allOrders().find((item) => item.reference === reference)
        if (!order) throw new Error(`No order ${reference} in the prototype.`)
        return withLocation(order)
      }, 400),
    getInvoice: async (reference) => {
      await pause()
      if (options.isOffline()) throw new PrototypeNetworkError()
      const order = book.allOrders().find((item) => item.reference === reference)
      if (!order) throw new Error(`No order ${reference} in the prototype.`)
      return prototypeInvoice(withLocation(order))
    },
    listPrinters: () => call(() => [...printers].sort((a, b) => Number(b.isDefault) - Number(a.isDefault)).map(({ id, name, isDefault }) => ({ id, name, isDefault }))),
    signatureLink: async (path) => path,
    orderHistory: async () => null,
    invoiceLink: async (path) => path,
    listPrintProblems: () => call(() => []),
    printInvoice: () => call(() => 'sent' as const, 900),
    getCatalog: (locationId) =>
      call(() => {
        const location = locations.get(locationId)
        if (!location) throw new Error(`Unknown location ${locationId}`)
        return book.catalogFor(location.clientName)
      }),
    getDeliveryTimes: () => call(() => book.deliveryTimes()),
    getSettings: () => call(() => ({ editor: 'admin' as const, values: { ...settings, 'deliveries.times': book.deliveryTimes() }, facts: { officeUsers: 1 }, onboarded: false })),
    changeSettings: (changes, confirmed) => call(() => changeSettings(changes, confirmed), 400),
    listMembers: () => call(() => members),
    inviteMember: (member) => call(() => invite(member), 500),
    changeMember: (change) => call(() => changeMember(change), 400),
    listPrinterEntries: () => call(() => printers),
    listRoutes: () => call(() => ({ ...routeBook, drivers: members.map(({ id, name }) => ({ id, name })) })),
    changeRoutes: (change) => call(() => changeRoutes(change), 400),
    listProducts: () => call(() => products.book()),
    saveProduct: (product) => call(() => products.save(product), 400),
    importProducts: (table) => call(() => products.importTable(table), 600),
    setProductPhoto: (productId, photo) => call(() => products.setPhoto(productId, photo), 700),
    productPhotoLinks: async (paths) => new Map(paths.map((path) => [path, path])),
    listPhotoRequests: () => call(() => products.photoRequests.list()),
    listenForPhotoRequests: (changed) => products.photoRequests.listen(changed),
    generateProductPhoto: (productId) => call(() => products.photoRequests.generate(productId), 400),
    answerProductPhoto: (requestId, answer) => call(() => products.photoRequests.answer(requestId, answer), 400),
    productPhotos: () => call(() => Object.fromEntries(book.dataset.catalog.products.flatMap((product) => (product.photo ? [[product.id, product.photo]] : [])))),
    listRoles: () => call(() => roles.map((role) => ({ ...role, people: holders().filter((id) => id === role.id).length }))),
    changeRoles: (change) => call(() => changeRoles(change), 400),
    listClients: () =>
      call(() => clientBook.map(({ client, locations, people }) => ({ id: client.id, name: client.name, active: client.active, locations: locations.length, people: people.length })).sort((a, b) => a.name.localeCompare(b.name))),
    getClient: (id) =>
      call(() => {
        const found = clientBook.find((entry) => entry.client.id === id)
        if (!found) throw new RefusedError('not_allowed')
        return { ...found, client: { ...found.client, priceListId: prices.listOfClient(id) }, locations: found.locations.map((location) => ({ ...location, priceListId: prices.listOfLocation(location.id) })) }
      }),
    async suggestAddresses(text) {
      await pause()
      const words = text.toLocaleLowerCase()
      return { status: 'ok', result: prototypeAddresses.filter((place) => `${place.main} ${place.secondary}`.toLocaleLowerCase().includes(words)).map(({ id, main, secondary }) => ({ id, main, secondary })) }
    },
    async checkAddress(lines) {
      await pause()
      return { status: 'ok', result: prototypeCheck(lines) }
    },
    async pickAddress(placeId) {
      await pause()
      return { status: 'ok', result: prototypeAddresses.find((place) => place.id === placeId)?.address ?? null }
    },
    getClientSettings: (clientId) =>
      call(() => {
        const found = clientBook.find((entry) => entry.client.id === clientId)
        if (!found) throw new RefusedError('not_allowed')
        return {
          defaults: { clientSigns: true, seesChanges: true, everyone: false, tellSigner: true, allowances: { order_confirmed: true, order_changed_by_office: true, delivery_moved: true, order_delivered: true, cancel_answered: true, invoice_corrected: true }, signing: usualSigning, payments: { terms: businessTerms(), grouping: settings['statements.grouping'] === 'location' ? 'location' : 'client', receipts: settings['payments.receipts'] !== false, customersSee: settings['payments.customersSee'] === true } },
          client: { clientSigns: ownSettings.clients.get(clientId) ?? null, signing: ownSettings.signing.get(clientId) ?? {}, payments: Object.fromEntries(Object.entries(ownPayments.get(clientId) ?? {}).filter(([, value]) => value !== null)) },
          locations: found.locations.map((location) => ({ id: location.id, seesChanges: ownSettings.seesChanges.get(location.id) ?? null, everyone: ownSettings.everyone.get(location.id) ?? null, tellSigner: ownSettings.tellSigner.get(location.id) ?? null, allowances: { ...ownSettings.allowances.get(location.id) }, signing: ownSettings.signing.get(location.id) ?? {} })),
        }
      }),
    readEventSettings: (place) =>
      call(() => {
        const found = eventLevels(place)
        const chain: EventChain = found.map(({ level, id }) => ({ level, values: ownEvents.get(id) ?? [] }))
        const above = found.slice(0, -1).reverse().find(({ id }) => ownEveryone.has(id))
        const own = found.length > 1 ? (ownEveryone.get(found.at(-1)?.id ?? '') ?? null) : null
        return { level: found.at(-1)?.level ?? 'business', chain, everyone: { own, inherited: above ? ownEveryone.get(above.id) === true : settings['notices.everyoneAtLocation'] === true } }
      }),
    saveEventSettings: (place, changes) =>
      call(() => {
        const id = eventLevels(place).at(-1)?.id ?? 'business'
        const same = (a: Omit<EventValue, 'value'>, b: Omit<EventValue, 'value'>) => a.side === b.side && a.event === b.event && a.setting === b.setting
        const kept = (ownEvents.get(id) ?? []).filter((value) => !changes.some((change) => same(value, change)))
        ownEvents.set(id, [...kept, ...changes.flatMap(({ value, ...rest }) => (value === null ? [] : [{ ...rest, value }]))])
      }, 300),
    saveTellEveryone: (place, everyone) =>
      call(() => {
        const id = eventLevels(place).at(-1)?.id ?? 'business'
        if (everyone === null) ownEveryone.delete(id)
        else ownEveryone.set(id, everyone)
      }, 300),
    seeAsCustomer: (locationId) =>
      call(() => {
        const client = clientBook.find((entry) => entry.locations.some((place) => place.id === locationId))
        const place = client?.locations.find((item) => item.id === locationId)
        if (!client || !place) throw new RefusedError('not_allowed')
        return { locationId, locationName: place.name, clientId: client.client.id, clientName: client.client.name }
      }),
    saveClientSettings: (clientId, clientSigns) =>
      call(() => void (clientSigns === null ? ownSettings.clients.delete(clientId) : ownSettings.clients.set(clientId, clientSigns)), 300),
    saveSigningChoices: (clientId, locationId, own) => call(() => void ownSettings.signing.set(locationId ?? clientId, own), 300),
    saveLocationSettings: (locationId, { seesChanges, everyone, tellSigner, allowances }) =>
      call(() => {
        if (seesChanges === null) ownSettings.seesChanges.delete(locationId)
        else ownSettings.seesChanges.set(locationId, seesChanges)
        if (everyone === null) ownSettings.everyone.delete(locationId)
        else ownSettings.everyone.set(locationId, everyone)
        if (tellSigner === null) ownSettings.tellSigner.delete(locationId)
        else ownSettings.tellSigner.set(locationId, tellSigner)
        ownSettings.allowances.set(locationId, Object.fromEntries(Object.entries(allowances).filter(([, allowed]) => allowed !== null)) as Partial<Record<ChefEvent, boolean>>)
      }, 300),
    listOwedInvoices: (clientId) => call(() => ({ ...payments.owed(ledgerKey(clientId)), methods: paymentSettingsOf({ methods: settings['payments.methods'] }).methods })),
    clientBalance: (clientId) =>
      call(() => {
        const found = clientBook.find((entry) => entry.client.id === clientId)
        if (!found) throw new RefusedError('not_allowed')
        const { invoices, creditCents } = payments.owed(found.client.name)
        const own = ownPayments.get(clientId)?.terms
        return {
          clientId,
          clientName: found.client.name,
          ...balanceOf(invoices),
          creditCents,
          terms: isTerms(own) ? { days: own, own: true } : { days: businessTerms(), own: false },
          locations: found.locations.map((place) => ({ locationId: place.id, locationName: place.name, ...balanceOf(invoices.filter((invoice) => invoice.locationId === place.id)) })),
          billingContacts: billingContacts.get(clientId) ?? [],
        }
      }),
    saveBillingContacts: (clientId, contacts) =>
      call(() => {
        const emails = contacts.map((contact) => contact.email.trim().toLowerCase())
        if (new Set(emails).size !== emails.length) throw new RefusedError('invalid')
        const kept = billingContacts.get(clientId) ?? []
        if (contacts.some((contact) => contact.id !== undefined && !kept.some((was) => was.id === contact.id))) throw new RefusedError('stale')
        const saved = contacts.map((contact, index) => ({ ...contact, id: contact.id ?? `contact-${Date.now()}-${index}`, email: contact.email.trim() }))
        billingContacts.set(clientId, saved)
        return saved
      }, 400),
    saveClientPayments: (clientId, own) =>
      call(() => {
        const merged: ClientPaymentsChange = { ...ownPayments.get(clientId), ...own }
        ownPayments.set(clientId, Object.fromEntries(Object.entries(merged).filter(([, value]) => value !== null)))
      }, 300),
    findPayments: (filter) => call(() => payments.find(filter.clientId ? { ...filter, clientId: ledgerKey(filter.clientId) } : filter)),
    agingReport: () =>
      call(() => {
        const rows = agingOrder(
          clientBook
            .map(({ client }) => {
              const { invoices, creditCents } = payments.owed(client.name)
              return { clientId: client.id, clientName: client.name, creditCents, ...balanceOf(invoices) }
            })
            .filter((row) => row.owedCents > 0 || row.creditCents > 0),
        )
        return { clients: rows, totals: agingTotals(rows) }
      }),
    listStatements: (filter) => call(() => statements.list(filter)),
    getStatement: (statementId) => call(() => statements.get(statementId)),
    prepareStatement: ({ clientId, locationId, replaces, requestId }) =>
      call(() => statements.prepare({ clientId, clientName: ledgerKey(clientId), requestId, ...(locationId ? { locationId } : {}), ...(replaces ? { replaces } : {}) }), 700),
    sendStatement: ({ statementId, to }) => call(() => statements.send(statementId, to), 700),
    cancelStatement: (statementId, reason) => call(() => statements.cancel(statementId, reason), 400),
    recordPayment: (payment) => call(() => payments.recordPayment({ ...payment, clientId: ledgerKey(payment.clientId) }), 500),
    reversePayment: (paymentId, kind, reason) => call(() => payments.reversePayment(paymentId, kind, reason), 400),
    reverseApplication: (applicationId) => call(() => payments.reverseApplication(applicationId), 400),
    applyCredit: (clientId, invoiceId, requestId, amountCents) => call(() => payments.applyCredit(clientId, invoiceId, requestId, amountCents), 400),
    creditMemos: (invoiceId) => call(() => payments.creditable(invoiceId)),
    issueCreditMemo: (request) => call(() => payments.issueCreditMemo(request.invoiceId, request.lines, request.memo ?? '', request.requestId), 400),
    voidCreditMemo: (memoId, reason) => call(() => payments.voidCreditMemo(memoId, reason), 400),
    openingBalance: () => call(() => payments.openingBalance()),
    previewOpeningBalance: (asOf) => call(() => payments.previewOpening(asOf)),
    setOpeningBalance: ({ asOf, open, requestId }) => call(() => payments.setOpening(asOf, open, requestId), 700),
    listPriceLists: () => call(() => prices.summaries()),
    getPriceList: (id) => call(() => prices.detail(id)),
    savePriceList: (list) => call(() => prices.save(list), 400),
    removePriceList: (id) => call(() => prices.remove(id), 400),
    setPrices: (listId, changes) => call(() => prices.setPrices(listId, changes), 300),
    importPrices: (listId, table) => call(() => prices.importTable(listId, table), 600),
    assignPriceList: (target, listId) => call(() => prices.assign(target, listId), 300),
    changeClients: (change) => call(() => changeClients(change), 400),
    savePrinter: (edit) => call(() => savePrinter(edit), 400),
    removePrinter: (id) => call(() => removePrinter(id), 400),
    async setBrandImage(kind, file) {
      await pause(500)
      if (options.isOffline()) throw new PrototypeNetworkError()
      await keepBrandImage(kind, file)
    },
    brandImageUrl: (path) => brandImages.get(path) ?? '',
    async brandFromWebsite(website) {
      await pause(900)
      if (options.isOffline()) throw new PrototypeNetworkError()
      const address = siteAddress(website)
      if (!address) throw new RefusedError('invalid', 'website')
      return demoSiteBrand(address)
    },
    saveDeliveryTimes: (setting) =>
      call(() => {
        // What the use case will do: the same rule as the screen, on the server's side.
        if (rangesToFix(setting).length > 0) throw new Error('A delivery time ends before it starts.')
        book.saveDeliveryTimes(JSON.parse(JSON.stringify(setting)))
        options.onSaved?.()
        return book.deliveryTimes()
      }, 400),
  }
}

/** A made-up site's look, for the demo: a wordmark for light and dark screens, and no app icon, so it is made from the logo. */
function demoSiteBrand(address: URL): SiteBrand {
  const name = address.hostname.replace(/^www\./, '').split('.')[0] ?? 'demo'
  const wordmark = (fill: string) =>
    btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="120" viewBox="0 0 480 120"><circle cx="60" cy="60" r="44" fill="#f59e0b"/><text x="122" y="80" font-family="Helvetica, Arial, sans-serif" font-size="56" font-weight="700" fill="${fill}">${name.slice(0, 10)}</text></svg>`)
  return {
    website: address.href,
    name,
    colors: { primary: '#0f7b3f', secondary: '#f59e0b', background: '#fbf7ee' },
    logo: { data: wordmark('#0f7b3f'), type: 'svg' },
    logoDark: { data: wordmark('#ffffff'), type: 'svg' },
  }
}
