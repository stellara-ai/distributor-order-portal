/** The notification worker's database, with the server's key: no person is signed in. */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { type AccountEvent, allEvents, alsoOtherGroup, channels, isBillingEvent, isCustomerEvent, orderEventOf, isDriverEvent, type TruckChange, truckChanges, truckKey, type TruckLine } from '../core/notifications.ts'
import type { AccountContext, AskedCandidate, Claimed, EventContext, NotifyStore } from '../use-cases/notifyWorker.ts'
import { appLink, orderLinks } from '../core/appLink.ts'
import { askedNoticeAllowed, featuresInForce, keptFeatures } from '../core/customerFeatures.ts'
import { orderedOn } from '../core/favorites.ts'
import type { Weekday } from '../core/ordering.ts'
import { audienceOf, mayDrive } from '../core/permissions.ts'
import { driversHearing, type Routing } from '../core/routes.ts'
import { readEventBook, readEventChoices } from './eventChains.ts'
import { loadAppHost, loadChannelSwitches } from './messagingStore.ts'
import { definitionOf } from '../core/events.ts'
import { keyWords, readyRoleWords } from '../core/notificationWords.ts'
import { rowsOf } from './orderTables.ts'

const event = z.enum(allEvents)
const channel = z.enum(channels)
const language = z.enum(['en', 'es'])
// Each link to roles named: memberships reach roles directly and through their locations.
const memberColumns = 'id, client_id, language, email, phone, all_locations, membership_locations (location_id), roles!memberships_role_id_business_id_fkey (permissions)'

const pendingRows = z.array(z.object({
  id: z.number(),
  business_id: z.string(),
  event,
  order_id: z.string().nullable(),
  created_at: z.string(),
  actor_membership_id: z.string().nullable(),
  details: z.record(z.string(), z.unknown()),
}))
const orderRow = z.object({ id: z.string(), business_id: z.string(), location_id: z.string(), reference: z.string(), delivery_date: z.string(), placed_by: z.string().nullable(), note: z.string() })
const locationRow = z.object({ name: z.string(), client_id: z.string(), client_notify_everyone: z.boolean().nullable(), clients: z.object({ client_notify_everyone: z.boolean().nullable() }).nullable() })
const businessRow = z.object({ name: z.string(), client_notify_everyone: z.boolean(), time_zone: z.string(), default_document_language: language.nullable() })
const itemRows = z.array(z.object({ product_id: z.string().nullable(), quantity: z.number(), name_en: z.string(), name_es: z.string(), unit_en: z.string(), unit_es: z.string() }))
const memberRows = z
  .array(z.object({ id: z.string(), client_id: z.string().nullable(), language, email: z.string(), phone: z.string().nullable(), all_locations: z.boolean(), membership_locations: z.array(z.object({ location_id: z.string() })), roles: z.object({ permissions: z.array(z.string()) }) }))
  .transform((rows) => rows.map(({ roles, ...person }) => ({ ...person, permissions: roles.permissions, role: audienceOf(person.client_id, roles.permissions), mayDrive: mayDrive(person.client_id, roles.permissions) })))
const whatsapp = z.object({ template: z.string(), language, params: z.array(z.string()), text: z.string() })
const payload = z.object({ title: z.string(), body: z.string(), reference: z.string(), link: z.string().optional(), open: z.string().optional(), attachment: z.object({ delivery: z.string() }).optional(), whatsapp: whatsapp.optional() })
const claimedRow = z.object({ id: z.string(), business_id: z.string(), channel, address: z.string().nullable(), membership_id: z.string().nullable(), language, payload, attempts: z.number() })

/** How long the provider has to fetch an attached signed copy: a workflow may send it later. */
const COPY_LINK_SECONDS = 24 * 60 * 60

/**
 * A link to a delivery's signed copy of its invoice, for the email provider to attach, with its
 * file name; undefined while the copy is not drawn yet. Only the business's own delivery.
 */
export async function signedCopyLink(asServer: SupabaseClient, businessId: string, deliveryId: string): Promise<{ url: string; fileName: string } | undefined> {
  const found = await asServer.from('deliveries').select('signed_pdf_path').eq('business_id', businessId).eq('id', deliveryId).maybeSingle()
  const path = rowsOf('the signed copy', z.object({ signed_pdf_path: z.string().nullable() }).nullable(), found)?.signed_pdf_path
  if (!path) return undefined
  const { data, error } = await asServer.storage.from('invoices').createSignedUrl(path, COPY_LINK_SECONDS)
  if (error) throw new Error('Linking to the signed invoice failed')
  return { url: data.signedUrl, fileName: path.slice(path.lastIndexOf('/') + 1) }
}

/** How many events one run takes: the rest wait for the next minute. */
const EVENTS_PER_RUN = 100
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export function createNotifyStore(asServer: SupabaseClient): NotifyStore {
  const read = async <T>(what: string, schema: z.ZodType<T>, query: PromiseLike<{ data: unknown; error: { code: string; message: string } | null }>) => rowsOf(what, schema, await query)

  /**
   * The drivers who hear of an order: the driver of its kitchen's route on its day (and on the day
   * it moved from), or everyone who may drive when the kitchen is on no route or the business has
   * no routes. Whoever may drive hears as a driver, someone in the office too.
   */
  async function driversFor(businessId: string, locationId: string, days: readonly (string | undefined)[]) {
    const [staff, routing] = await Promise.all([
      read('the drivers', memberRows, asServer.from('memberships').select(memberColumns).eq('business_id', businessId).is('client_id', null).is('removed_at', null)),
      routingOf(businessId),
    ])
    const drivers = staff.filter((person) => person.mayDrive)
    const hearing = new Set(days.flatMap((day) => (day ? driversHearing(locationId, day, routing, drivers.map((driver) => driver.id)) : [])))
    return drivers.filter((person) => hearing.has(person.id)).map((person) => ({ ...person, role: 'driver' as const }))
  }

  /**
   * The customers told of an order: the person who placed it, and those who turned on "Orders
   * others place"; or, where the location says so, everyone at the client who may open the
   * location. Each only while they may still open it. A person with more than one location is
   * marked, so their notice names this one.
   */
  async function customersTold(order: z.infer<typeof orderRow>, location: z.infer<typeof locationRow>, everyone: boolean) {
    const members = asServer.from('memberships').select(memberColumns).eq('business_id', order.business_id).eq('client_id', location.client_id).is('removed_at', null)
    const [found, places] = await Promise.all([
      everyone
        ? read('the location’s people', memberRows, members)
        : order.placed_by
          ? read('the chef and who asked', memberRows, members.or(`id.eq.${order.placed_by},told_of_others_orders.eq.true`))
          : read('who asked', memberRows, members.eq('told_of_others_orders', true)),
      read('the client’s locations', z.array(z.object({ id: z.string() })), asServer.from('locations').select('id').eq('client_id', location.client_id).eq('active', true)),
    ])
    return found
      .filter((member) => member.role === 'client' && (member.all_locations || member.membership_locations.some((place) => place.location_id === order.location_id)))
      .map((member) => ({ ...member, manyPlaces: (member.all_locations ? places.length : member.membership_locations.length) > 1 }))
  }

  /**
   * The person an invoice was signed for, in their name, by someone else's hand or device: a
   * customer's user, or a contact by their email, in the invoice's language. Signed on the
   * business's device, the location's people too. And whose device it was.
   */
  async function signerOf(order: z.infer<typeof orderRow>, location: z.infer<typeof locationRow>, details: Record<string, unknown>, actor: string | null) {
    const signedFor = z.object({ membership: z.string().optional(), contact: z.string().optional(), others: z.boolean().optional(), name: z.string().optional() }).catch({}).parse(details.signed_for)
    const [named, others, contacts, invoices, holders] = await Promise.all([
      signedFor.membership
        ? read('the signer', memberRows, asServer.from('memberships').select(memberColumns).eq('business_id', order.business_id).eq('id', signedFor.membership).not('client_id', 'is', null).is('removed_at', null))
        : [],
      signedFor.others ? customersTold(order, location, true) : [],
      signedFor.contact
        ? read('the signer’s email', z.array(z.object({ email: z.string().nullable() })), asServer.from('location_contacts').select('email').eq('business_id', order.business_id).eq('id', signedFor.contact))
        : [],
      read('the invoice’s language', z.array(z.object({ language })), asServer.from('invoices').select('language').eq('business_id', order.business_id).eq('order_id', order.id).eq('status', 'issued').limit(1)),
      actor ? read('whose device', z.array(z.object({ name: z.string() })), asServer.from('memberships').select('name').eq('id', actor)) : [],
    ])
    const email = contacts[0]?.email?.trim()
    return {
      people: [...named, ...others.filter((person) => !named.some((signer) => signer.id === person.id))],
      addresses: email ? [{ channel: 'email' as const, address: email, language: invoices[0]?.language ?? 'en' }] : [],
      by: holders[0]?.name,
      signer: signedFor.name,
    }
  }

  /**
   * An invoice's notice to the client: its billing contacts who receive statements, by email, in the
   * client's document language. They have no account: no person, and no link to open.
   */
  async function billingContactsOf(clientId: string, fallback: 'en' | 'es') {
    const [contacts, clients] = await Promise.all([
      read('the billing contacts', z.array(z.object({ email: z.string().nullable() })), asServer.from('client_billing_contacts').select('email').eq('client_id', clientId).eq('active', true).eq('receives_statements', true)),
      read('the client’s language', z.array(z.object({ document_language: language.nullable() })), asServer.from('clients').select('document_language').eq('id', clientId)),
    ])
    const spoken = clients[0]?.document_language ?? fallback
    return contacts.flatMap((contact) => (contact.email?.trim() ? [{ channel: 'email' as const, address: contact.email.trim(), language: spoken }] : []))
  }

  /** Each row with its business's time zone, read once per business. */
  async function withZones<T extends { business_id: string }, U>(rows: readonly T[], make: (row: T, timeZone: string) => U): Promise<U[]> {
    const owners = [...new Set(rows.map((row) => row.business_id))]
    if (owners.length === 0) return []
    const zones = await read('the time zones', z.array(z.object({ id: z.string(), time_zone: z.string() })), asServer.from('businesses').select('id, time_zone').in('id', owners))
    return rows.flatMap((row) => {
      const zone = zones.find((value) => value.id === row.business_id)?.time_zone
      return zone ? [make(row, zone)] : []
    })
  }

  /** The business's routes, their stops, and the day's changes. */
  async function routingOf(businessId: string): Promise<Routing> {
    const [routes, stops, dayDrivers, dayStops] = await Promise.all([
      read('the routes', z.array(z.object({ id: z.string(), name: z.string(), driver_id: z.string().nullable() })), asServer.from('routes').select('id, name, driver_id').eq('business_id', businessId)),
      read('the routes’ stops', z.array(z.object({ location_id: z.string(), route_id: z.string(), position: z.number() })), asServer.from('route_stops').select('location_id, route_id, position').eq('business_id', businessId)),
      read('the day’s drivers', z.array(z.object({ route_id: z.string(), day: z.string(), driver_id: z.string() })), asServer.from('route_day_drivers').select('route_id, day, driver_id').eq('business_id', businessId)),
      read('the day’s stops', z.array(z.object({ location_id: z.string(), day: z.string(), route_id: z.string() })), asServer.from('route_day_stops').select('location_id, day, route_id').eq('business_id', businessId)),
    ])
    return {
      routes: routes.map((route) => ({ id: route.id, name: route.name, driverId: route.driver_id })),
      stops: stops.map((stop) => ({ locationId: stop.location_id, routeId: stop.route_id, position: stop.position })),
      dayDrivers: dayDrivers.map((change) => ({ routeId: change.route_id, day: change.day, driverId: change.driver_id })),
      dayStops: dayStops.map((change) => ({ locationId: change.location_id, day: change.day, routeId: change.route_id })),
    }
  }

  /** What goes on the truck for an order now, and what drivers were last told of it. */
  async function truckOf(orderId: string, day: string, wasDay: string | undefined, timeZone: string) {
    const [items, told] = await Promise.all([
      read('the lines', itemRows, asServer.from('order_items').select('product_id, quantity, name_en, name_es, unit_en, unit_es').eq('order_id', orderId).order('position')),
      read('what drivers were told', z.array(z.object({ payload: z.object({ truck: z.string().optional() }) })), asServer.from('notifications').select('payload').eq('order_id', orderId).in('event', ['driver_order_new', 'driver_order_changed']).order('created_at', { ascending: false }).limit(1)),
    ])
    const lines: TruckLine[] = items.map((item) => ({ productId: item.product_id, quantity: item.quantity, name: { en: item.name_en, es: item.name_es }, unit: { en: item.unit_en, es: item.unit_es } }))
    const lastTold = told[0]?.payload.truck
    return { lines, days: [day, wasDay] as (string | undefined)[], timeZone, truck: truckKey(lines), lastTold, changes: lastTold === undefined ? undefined : await changesSince(lastTold, lines) }
  }

  /** What changed on the truck since drivers were last told; a product taken off is named from the catalog. */
  async function changesSince(lastTold: string, lines: TruckLine[]): Promise<TruckChange[]> {
    const current = new Set(lines.map((line) => line.productId ?? line.name.en))
    const gone = lastTold.split('|').map((part) => part.slice(0, part.lastIndexOf(':'))).filter((key) => key && !current.has(key) && UUID.test(key))
    const products =
      gone.length === 0
        ? []
        : await read('the products taken off', z.array(z.object({ id: z.string(), name_en: z.string(), name_es: z.string(), unit_en: z.string(), unit_es: z.string() })), asServer.from('products').select('id, name_en, name_es, unit_en, unit_es').in('id', gone))
    return truckChanges(lastTold, lines, (key) => {
      const product = products.find((row) => row.id === key)
      return product ? { name: { en: product.name_en, es: product.name_es }, unit: { en: product.unit_en, es: product.unit_es } } : undefined
    })
  }

  return {
    async pendingEvents() {
      const query = asServer.from('notification_events').select('id, business_id, event, order_id, created_at, actor_membership_id, details').is('expanded_at', null).order('id').limit(EVENTS_PER_RUN)
      const rows = await read('the events', pendingRows, query)
      return rows.map((row) => ({ id: row.id, businessId: row.business_id, event: row.event, orderId: row.order_id, createdAt: row.created_at, actorMembershipId: row.actor_membership_id, details: row.details }))
    },

    async accountContext(source) {
      const { businessId, details } = source
      const happened = orderEventOf(source.event)
      const heardBy = definitionOf(happened).heardBy ?? 'team.manage'
      const text = (value: unknown) => (typeof value === 'string' && value ? value : undefined)
      const roleId = text(details.role)
      const memberId = details.action === 'save_role' || details.action === 'remove_role' ? undefined : text(details.entity_id)
      const [business, host, team, role, member] = await Promise.all([
        read('the business', businessRow, asServer.from('businesses').select('name, client_notify_everyone, time_zone, default_document_language').eq('id', businessId).single()),
        loadAppHost(asServer, businessId),
        read('the team', memberRows, asServer.from('memberships').select(memberColumns).eq('business_id', businessId).is('client_id', null).is('removed_at', null)),
        roleId ? read('the role', z.array(z.object({ name: z.string().nullable(), ready: z.string().nullable() })), asServer.from('roles').select('name, ready').eq('id', roleId).eq('business_id', businessId)) : Promise.resolve([]),
        memberId && !text(details.name) ? read('the person', z.array(z.object({ name: z.string() })), asServer.from('memberships').select('name').eq('id', memberId).eq('business_id', businessId)) : Promise.resolve([]),
      ])
      // Whoever manages what it is about: the team, or the business's settings.
      const people = team.filter((person) => person.permissions.includes(heardBy))
      const ids = people.map((person) => person.id)
      const [book, choices, templates, channelSwitches] = await Promise.all([
        readEventBook(asServer, businessId),
        readEventChoices(asServer, ids),
        read('the wording', z.array(z.object({ event, channel, language, subject: z.string().nullable(), body: z.string() })), asServer.from('notification_templates').select('event, channel, language, subject, body').eq('business_id', businessId).eq('event', source.event)),
        loadChannelSwitches(asServer, businessId),
      ])
      const found = role[0]
      const named = found?.ready ? readyRoleWords[found.ready] : found?.name ? { en: found.name, es: found.name } : text(details.name) && !memberId ? { en: text(details.name) as string, es: text(details.name) as string } : undefined
      const person = memberId ? (text(details.name) ?? member[0]?.name) : undefined
      const key = text(details.kind) ? keyWords[details.kind as string] : undefined
      const page: Record<AccountEvent, string> = {
        team_member_added: '/office/settings/users',
        team_member_removed: '/office/settings/users',
        person_role_changed: '/office/settings/users',
        role_changed: '/office/settings/roles',
        account_key_changed: '/office/settings/events',
        messaging_changed: '/office/settings/events',
      }
      const context: AccountContext = {
        businessId,
        channels: channelSwitches,
        audience: {
          people: people.map((person) => ({ membershipId: person.id, role: person.role, language: person.language, email: person.email, phone: person.phone })),
          addresses: [],
          locationId: '',
          chain: book.business,
          choices: choices.filter((choice) => choice.event === happened),
        },
        facts: { business: business.name, reference: '', location: '', date: '', ...(person ? { person } : {}), ...(named ? { role: named } : {}), ...(key ? { key } : {}) },
        templates,
        ...(host ? { link: appLink(host, page[source.event]) } : {}),
      }
      return context
    },

    async contextOf(source) {
      const order = await read('the order', orderRow, asServer.from('orders').select('id, business_id, location_id, reference, delivery_date, placed_by, note').eq('id', source.orderId).single())
      const businessId = order.business_id
      const [location, business, host, invoices] = await Promise.all([
        read('the location', locationRow, asServer.from('locations').select('name, client_id, client_notify_everyone, clients (client_notify_everyone)').eq('id', order.location_id).single()),
        read('the business', businessRow, asServer.from('businesses').select('name, client_notify_everyone, time_zone, default_document_language').eq('id', businessId).single()),
        loadAppHost(asServer, businessId),
        // An overdue notice names its own invoice; any other the order's latest issued one.
        typeof source.details.invoice === 'string'
          ? read('the invoice', z.array(z.object({ number: z.string() })), asServer.from('invoices').select('number').eq('id', source.details.invoice).eq('order_id', source.orderId))
          : read('the invoice', z.array(z.object({ number: z.string() })), asServer.from('invoices').select('number').eq('order_id', source.orderId).eq('status', 'issued').order('revision', { ascending: false }).limit(1)),
      ])
      const billing = isBillingEvent(source.event)

      const chef = isCustomerEvent(source.event)
      const driver = isDriverEvent(source.event)
      const members = asServer.from('memberships').select(memberColumns).eq('business_id', businessId).is('removed_at', null)
      // Signed in someone's name: only that person hears of it.
      const signedFor = source.event === 'signed_for_you' ? await signerOf(order, location, source.details, source.actorMembershipId) : undefined
      const action = typeof source.details.action === 'string' ? source.details.action : undefined
      const days = [order.delivery_date, typeof source.details.was_delivery_date === 'string' ? source.details.was_delivery_date : undefined]
      const office = async () => (await read('the office', memberRows, members.is('client_id', null))).filter((person) => person.role === 'admin')
      // A team notification reaches its group; and the other group too where that group has no words of its own for the event.
      const team = async () => {
        const [own, other] = await Promise.all([
          driver ? driversFor(businessId, order.location_id, days) : office(),
          alsoOtherGroup(source.event, action) ? (driver ? office() : driversFor(businessId, order.location_id, days)) : Promise.resolve([]),
        ])
        return [...own, ...other.filter((person) => !own.some((known) => known.id === person.id))]
      }
      const people = signedFor
        ? signedFor.people
        : billing
          ? []
          : chef
          ? await customersTold(order, location, location.client_notify_everyone ?? location.clients?.client_notify_everyone ?? business.client_notify_everyone)
          : await team()
      const ids = people.map((person) => person.id)
      const happened = orderEventOf(source.event, action)

      const [book, choices, addresses, templates, channelSwitches] = await Promise.all([
        readEventBook(asServer, businessId),
        readEventChoices(asServer, ids),
        signedFor
          ? signedFor.addresses
          : billing
          ? billingContactsOf(location.client_id, business.default_document_language ?? 'en')
          : chef
          ? read('the location’s addresses', z.array(z.object({ channel: z.enum(['email', 'sms', 'whatsapp']), address: z.string(), language })), asServer.from('location_notification_addresses').select('channel, address, language').eq('location_id', order.location_id))
          : [],
        read('the wording', z.array(z.object({ event, channel, language, subject: z.string().nullable(), body: z.string() })), asServer.from('notification_templates').select('event, channel, language, subject, body').eq('business_id', businessId).eq('event', source.event)),
        loadChannelSwitches(asServer, businessId),
      ])

      const driving = driver ? await truckOf(source.orderId, order.delivery_date, typeof source.details.was_delivery_date === 'string' ? source.details.was_delivery_date : undefined, business.time_zone) : undefined

      const context: EventContext = {
        businessId,
        channels: channelSwitches,
        audience: {
          people: people.map((person) => ({ membershipId: person.id, role: person.role, language: person.language, email: person.email, phone: person.phone, ...('manyPlaces' in person && person.manyPlaces ? { manyPlaces: true } : {}) })),
          addresses,
          locationId: order.location_id,
          ...(action ? { action } : {}),
          chain: book.location(order.location_id, location.client_id),
          choices: choices.filter((choice) => choice.event === happened),
        },
        facts: {
          business: business.name,
          reference: order.reference,
          location: location.name,
          date: order.delivery_date,
          // A voided invoice is no longer issued: its notice names it from the step.
          ...(source.details.action === 'void_invoice' && typeof source.details.number === 'string'
            ? { invoice: source.details.number }
            : invoices[0]
              ? { invoice: invoices[0].number }
              : {}),
          ...(typeof source.details.reason === 'string' && source.details.reason ? { reason: source.details.reason } : {}),
          ...(typeof source.details.replaces === 'string' && source.details.replaces ? { replaces: source.details.replaces } : {}),
          ...(signedFor?.by ? { by: signedFor.by } : {}),
          ...(signedFor?.signer ? { signer: signedFor.signer } : {}),
          ...(driving ? { lines: driving.lines, ...(order.note ? { note: order.note } : {}), ...(driving.days[1] ? { previousDate: driving.days[1] } : {}), ...(source.event === 'driver_order_changed' && driving.changes ? { changes: driving.changes } : {}) } : {}),
        },
        templates,
        links: host && !billing ? orderLinks(host, { reference: order.reference, day: order.delivery_date }) : {},
        ...(signedFor && typeof source.details.delivery === 'string' ? { signedCopy: source.details.delivery } : {}),
        ...(driving ? { driving: { days: driving.days, timeZone: driving.timeZone, truck: driving.truck, ...(driving.lastTold ? { lastTold: driving.lastTold } : {}) } } : {}),
      }
      return context
    },

    async add(notifications) {
      const at = new Date().toISOString()
      const rows = notifications.map((row) => ({
        business_id: row.businessId,
        membership_id: row.membershipId ?? null,
        address: row.address ?? null,
        event: row.event,
        channel: row.channel,
        language: row.language,
        order_id: row.orderId ?? null,
        payload: row.payload,
        dedupe_key: row.dedupeKey,
        // The in-app list is the delivery: it is there once it is kept.
        ...(row.channel === 'in_app' ? { status: 'sent', sent_at: at } : {}),
      }))
      const inApp = rows.filter((row) => row.channel === 'in_app')
      const others = rows.filter((row) => row.channel !== 'in_app')
      for (const batch of [inApp, others]) {
        if (batch.length === 0) continue
        const { error } = await asServer.from('notifications').upsert(batch, { onConflict: 'dedupe_key', ignoreDuplicates: true })
        if (error) throw new Error(`Keeping the notifications failed: ${error.code}`)
      }
    },

    async markExpanded(ids) {
      const { error } = await asServer.from('notification_events').update({ expanded_at: new Date().toISOString() }).in('id', ids).is('expanded_at', null)
      if (error) throw new Error(`Recording the events failed: ${error.code}`)
    },

    async lateCandidates() {
      const businesses = await read('the cutoffs', z.array(z.object({ id: z.string(), order_cutoff: z.string(), time_zone: z.string() })), asServer.from('businesses').select('id, order_cutoff, time_zone').not('order_cutoff', 'is', null))
      if (businesses.length === 0) return []
      // Two days ahead covers every time zone; the worker checks each against its own cutoff.
      const until = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)
      const orders = await read('the open orders', z.array(z.object({ id: z.string(), business_id: z.string(), delivery_date: z.string() })), asServer.from('orders').select('id, business_id, delivery_date').eq('status', 'sent').in('business_id', businesses.map((value) => value.id)).lte('delivery_date', until).limit(500))
      if (orders.length === 0) return []
      const told = await read('what was told', z.array(z.object({ dedupe_key: z.string() })), asServer.from('notifications').select('dedupe_key').eq('event', 'order_not_invoiced').in('order_id', orders.map((value) => value.id)))
      const keys = told.map((row) => row.dedupe_key)
      return orders.flatMap((order) => {
        const owner = businesses.find((value) => value.id === order.business_id)
        if (!owner || keys.some((key) => key.startsWith(`late:${order.id}:${order.delivery_date}:`))) return []
        return [{ orderId: order.id, deliveryDate: order.delivery_date, cutoff: owner.order_cutoff, timeZone: owner.time_zone }]
      })
    },

    async undeliveredCandidates() {
      // Yesterday to tomorrow covers every time zone; the worker checks each day's end where its business is.
      const from = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)
      const until = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
      const rows = await read('the orders not delivered', z.array(z.object({ id: z.string(), business_id: z.string(), delivery_date: z.string() })), asServer.from('orders').select('id, business_id, delivery_date').in('status', ['sent', 'confirmed']).gte('delivery_date', from).lte('delivery_date', until).limit(1000))
      return withZones(rows, (row, timeZone) => ({ orderId: row.id, businessId: row.business_id, deliveryDate: row.delivery_date, timeZone }))
    },

    async overdueCandidates() {
      const rows = await read('the overdue invoices', z.array(z.object({ id: z.string(), business_id: z.string(), order_id: z.string().nullable(), days_overdue: z.number() })), asServer.from('invoice_balances').select('id, business_id, order_id, days_overdue').gt('owed_cents', 0).gt('days_overdue', 0).order('days_overdue').limit(1000))
      const owned = await withZones(rows, (row, timeZone) => (row.order_id ? { invoiceId: row.id, orderId: row.order_id, businessId: row.business_id, daysOverdue: row.days_overdue, timeZone } : undefined))
      return owned.filter((item) => item !== undefined)
    },

    async checked(keys) {
      if (keys.length === 0) return new Set<string>()
      const found = new Set<string>()
      // In batches, so a long list never makes too long an address.
      for (let at = 0; at < keys.length; at += 200) {
        const rows = await read('what the clock looked at', z.array(z.object({ key: z.string() })), asServer.from('notification_checks').select('key').in('key', keys.slice(at, at + 200)))
        for (const row of rows) found.add(row.key)
      }
      return found
    },

    async markChecked(businessId, key) {
      const { error } = await asServer.from('notification_checks').upsert({ key, business_id: businessId }, { onConflict: 'key', ignoreDuplicates: true })
      if (error) throw new Error(`Recording what the clock looked at failed: ${error.code}`)
    },

    async askedCandidates() {
      const days = z.array(z.number().int().min(0).max(6)).transform((list) => list as Weekday[])
      const zone = z.object({ time_zone: z.string() })
      const [reminders, favorites] = await Promise.all([
        read('the reminders', z.array(z.object({ id: z.string(), business_id: z.string(), membership_id: z.string(), location_id: z.string(), days, remind_at: z.string(), businesses: zone })), asServer.from('order_reminders').select('id, business_id, membership_id, location_id, days, remind_at, businesses (time_zone)')),
        read('the scheduled favorites', z.array(z.object({ id: z.string(), business_id: z.string(), location_id: z.string(), name: z.string(), days, ready_at: z.string(), auto_send: z.boolean(), businesses: zone, favorite_skips: z.array(z.object({ day: z.string() })) })), asServer.from('favorite_orders').select('id, business_id, location_id, name, days, ready_at, auto_send, businesses (time_zone), favorite_skips (day)').neq('days', '{}')),
      ])
      // Only where the business lets the location's people have them (customerFeatures.ts).
      const locations = [...new Set([...reminders, ...favorites].map((row) => row.location_id))]
      const featureRows = locations.length === 0 ? [] : await read('what the locations may use', z.array(z.object({ location_id: z.string(), features: z.unknown() })), asServer.rpc('features_at', { p_locations: locations }))
      const features = new Map(featureRows.map((row) => [row.location_id, featuresInForce(keptFeatures(row.features))]))
      const inForce = (locationId: string) => features.get(locationId) ?? featuresInForce({})
      return [
        ...reminders.filter((row) => askedNoticeAllowed('order_reminder', inForce(row.location_id))).map((row): AskedCandidate => ({ event: 'order_reminder', id: row.id, businessId: row.business_id, locationId: row.location_id, membershipId: row.membership_id, days: row.days, at: row.remind_at.slice(0, 5), timeZone: row.businesses.time_zone })),
        // One that sends on its own, where that is allowed, is told of by the scheduled sends instead.
        ...favorites
          .filter((row) => askedNoticeAllowed('favorite_ready', inForce(row.location_id)) && !(row.auto_send && inForce(row.location_id).autoSend))
          .map((row): AskedCandidate => ({ event: 'favorite_ready', id: row.id, businessId: row.business_id, locationId: row.location_id, name: row.name, days: row.days, at: row.ready_at.slice(0, 5), timeZone: row.businesses.time_zone, skipped: row.favorite_skips.map((skip) => skip.day) })),
      ]
    },

    async told(key) {
      const rows = await read('what was told', z.array(z.object({ id: z.string() })), asServer.from('notifications').select('id').like('dedupe_key', `${key}:%`).limit(1))
      return rows.length > 0
    },

    async orderedOn(locationId, day, timeZone) {
      // A day and a half back covers the day in every time zone; the rule decides which are that day.
      const since = new Date(Date.now() - 36 * 3_600_000).toISOString()
      const rows = await read('the day’s orders', z.array(z.object({ sent_at: z.string() })), asServer.from('orders').select('sent_at').eq('location_id', locationId).gte('sent_at', since))
      return orderedOn(rows.map((row) => row.sent_at), day, timeZone)
    },

    async askedContext(candidate) {
      const askedPath = (asked: AskedCandidate): string =>
        asked.event === 'order_reminder' ? '/order' : 'send' in asked && asked.send.id ? `/order?send=${encodeURIComponent(asked.send.id)}` : `/order?favorite=${encodeURIComponent(asked.id)}`
      const { businessId, locationId, event: asked } = candidate
      const [location, business, host, places] = await Promise.all([
        read('the location', z.object({ name: z.string(), client_id: z.string() }), asServer.from('locations').select('name, client_id').eq('id', locationId).single()),
        read('the business', z.object({ name: z.string() }), asServer.from('businesses').select('name').eq('id', businessId).single()),
        loadAppHost(asServer, businessId),
        read('the client’s locations', z.array(z.object({ id: z.string(), client_id: z.string() })), asServer.from('locations').select('id, client_id').eq('business_id', businessId).eq('active', true)),
      ])
      const members = asServer.from('memberships').select(memberColumns).eq('business_id', businessId).eq('client_id', location.client_id).is('removed_at', null)
      const found = await read('the location’s people', memberRows, candidate.event === 'order_reminder' ? members.eq('id', candidate.membershipId) : members)
      const own = places.filter((place) => place.client_id === location.client_id).length
      // Each while they may still open the location.
      const people = found.filter((member) => member.role === 'client' && (member.all_locations || member.membership_locations.some((place) => place.location_id === locationId)))
      const ids = people.map((person) => person.id)
      const [book, choices, templates, channelSwitches] = await Promise.all([
        readEventBook(asServer, businessId),
        readEventChoices(asServer, ids),
        read('the wording', z.array(z.object({ event, channel, language, subject: z.string().nullable(), body: z.string() })), asServer.from('notification_templates').select('event, channel, language, subject, body').eq('business_id', businessId).eq('event', asked)),
        loadChannelSwitches(asServer, businessId),
      ])
      return {
        businessId,
        channels: channelSwitches,
        audience: {
          people: people.map((person) => ({ membershipId: person.id, role: person.role, language: person.language, email: person.email, phone: person.phone, ...((person.all_locations ? own : person.membership_locations.length) > 1 ? { manyPlaces: true } : {}) })),
          // A location's own addresses hear of orders, not of reminders.
          addresses: [],
          locationId,
          chain: book.location(locationId, location.client_id),
          choices: choices.filter((choice) => choice.event === asked),
        },
        facts: {
          business: business.name,
          reference: '',
          location: location.name,
          date: '',
          ...('name' in candidate ? { favorite: candidate.name } : {}),
          ...('send' in candidate
            ? { time: candidate.at, by: candidate.send.by, ...(candidate.send.date ? { date: candidate.send.date } : {}), ...(candidate.send.reference ? { reference: candidate.send.reference } : {}), ...(candidate.send.variant ? { variant: candidate.send.variant } : {}) }
            : {}),
        },
        templates,
        ...(host ? { link: appLink(host, askedPath(candidate)) } : {}),
      }
    },

    async claim() {
      const { data, error } = await asServer.rpc('claim_notifications', { p_limit: 50 })
      if (error) throw new Error(`Reading what is due failed: ${error.code}`)
      const claimed: Claimed[] = []
      // One notice that does not fit is set aside on its own: the others still go now.
      for (const raw of z.array(z.object({ id: z.string() }).loose()).parse(data)) {
        const row = claimedRow.safeParse(raw)
        if (row.success) {
          claimed.push({ id: row.data.id, businessId: row.data.business_id, channel: row.data.channel, address: row.data.address, membershipId: row.data.membership_id, language: row.data.language, payload: row.data.payload, attempts: row.data.attempts })
          continue
        }
        const fields = [...new Set(row.error.issues.map((issue) => issue.path.join('.')))].join(', ')
        console.error(`notify: set aside notice ${raw.id}, missing or wrong: ${fields}`)
        const { error: failed } = await asServer.from('notifications').update({ status: 'skipped', error: `Not a notice the app can send (${fields})` }).eq('id', raw.id).eq('status', 'sending')
        if (failed) throw new Error(`Setting aside a notice failed: ${failed.code}`)
      }
      return claimed
    },

    async finish(id, outcome) {
      const change =
        outcome.status === 'sent'
          ? { status: 'sent', sent_at: new Date().toISOString(), error: null }
          : outcome.status === 'skipped'
            ? { status: 'skipped', error: outcome.error }
            : { status: 'failed', error: outcome.error, next_try_at: outcome.nextTryAt }
      const { error } = await asServer.from('notifications').update(change).eq('id', id).eq('status', 'sending')
      if (error) throw new Error(`Recording the notification failed: ${error.code}`)
    },
  }
}
