/**
 * Notifications and events (owner, 2026-12-07; `docs/events-plan.md`). The events as an order's
 * history shows them, and for each what a level decides: whether it shows on the order page,
 * whether a customer sees who did it, who on the business's team it goes to, and on which channels.
 * A level that sets nothing follows the one above it: location, client, business, then the app's
 * starting values here. Each person then opts out of In-app and Email, and in to SMS, WhatsApp and
 * Push.
 *
 * Pure, no I/O.
 */

export const orderEvents = [
  'ordered',
  'changed',
  'products_changed',
  'day_changed',
  'cancel_asked',
  'cancel_withdrawn',
  'kept',
  'canceled',
  'canceled_by_business',
  'invoiced',
  'invoice_undone',
  'invoice_voided',
  'invoice_corrected',
  'delivered',
  'delivery_late',
  'signed_for_you',
  'payment',
  'payment_taken_off',
  'credit',
  'credit_voided',
  'payment_overdue',
  'payment_still_overdue',
  'not_invoiced',
  'order_reminder',
  'favorite_ready',
  'scheduled_send',
  'team_member_added',
  'team_member_removed',
  'role_changed',
  'person_role_changed',
  'account_key_changed',
  'messaging_changed',
] as const
export type OrderEvent = (typeof orderEvents)[number]

/** The business's own people, and its customers. */
export const sides = ['team', 'customers'] as const
export type Side = (typeof sides)[number]

export const eventChannels = ['in_app', 'email', 'sms', 'whatsapp', 'push'] as const
export type EventChannel = (typeof eventChannels)[number]

/** In-app and Email reach a person unless they turn them off; the rest only once they turn them on. */
export const optInChannels: readonly EventChannel[] = ['sms', 'whatsapp', 'push']

/** The team's two groups an event goes to by default. */
export const teamGroups = ['office', 'drivers'] as const
export type TeamGroup = (typeof teamGroups)[number]

/** Every answer a level gives for an event. `who` is the customers' only; `office` and `drivers` the team's. */
export const eventSettings = ['page', 'who', 'office', 'drivers', ...eventChannels] as const
export type EventSetting = (typeof eventSettings)[number]

/** What a side decides, and the app's starting values for it. */
export interface SideStart {
  page?: boolean
  who?: boolean
  office?: boolean
  drivers?: boolean
  channels: readonly EventChannel[]
}

export interface EventDefinition {
  key: OrderEvent
  /** The audit actions it covers. Empty for a reminder, which no step in the history shows. */
  steps: readonly string[]
  team?: SideStart
  customers?: SideStart
  /** A customer's copy goes to the client's billing contacts, not to the location's people. */
  billing?: true
  /**
   * The team and the account's own: no order behind it, and it goes to whoever holds this
   * permission (who manages the team, or the business's settings), not to a group.
   */
  heardBy?: 'team.manage' | 'settings.manage'
}

const page = true
const notify: readonly EventChannel[] = ['in_app', 'email', 'push']
const quiet: readonly EventChannel[] = []

/**
 * The events, in the order every screen lists them. What customers see on an order's page starts with
 * the safe steps only (owner, 2026-12-12): the office's product changes, invoice corrections and credit
 * memos start off, as `private.event_start` has it, and so do the customers' notices of them.
 */
export const eventDefinitions: readonly EventDefinition[] = [
  { key: 'ordered', steps: ['submit_order'], team: { page, office: true, drivers: true, channels: ['in_app', 'push'] }, customers: { page, who: false, channels: quiet } },
  { key: 'changed', steps: ['change_order'], team: { page, office: true, drivers: true, channels: ['in_app', 'push'] }, customers: { page, who: false, channels: quiet } },
  { key: 'products_changed', steps: ['edit_line', 'add_line'], team: { page, office: false, drivers: true, channels: ['in_app', 'push'] }, customers: { page: false, who: false, channels: quiet } },
  { key: 'day_changed', steps: ['move_delivery'], team: { page, office: false, drivers: true, channels: ['in_app', 'push'] }, customers: { page, who: false, channels: notify } },
  { key: 'cancel_asked', steps: ['ask_to_cancel'], team: { page, office: true, drivers: false, channels: ['in_app', 'push'] }, customers: { page, who: false, channels: quiet } },
  { key: 'cancel_withdrawn', steps: ['withdraw_cancel'], team: { page, office: true, drivers: false, channels: ['in_app', 'push'] }, customers: { page, who: false, channels: quiet } },
  { key: 'kept', steps: ['keep_order'], team: { page, office: false, drivers: false, channels: quiet }, customers: { page, who: false, channels: notify } },
  { key: 'canceled', steps: ['cancel_order'], team: { page, office: false, drivers: true, channels: ['in_app', 'push'] }, customers: { page, who: false, channels: notify } },
  { key: 'canceled_by_business', steps: ['office_cancel'], team: { page, office: false, drivers: true, channels: ['in_app', 'push'] }, customers: { page, who: false, channels: notify } },
  { key: 'invoiced', steps: ['confirm_order', 'issue_invoice'], team: { page, office: true, drivers: false, channels: ['in_app'] }, customers: { page, who: false, channels: notify } },
  { key: 'invoice_undone', steps: ['undo_confirm'], team: { page, office: false, drivers: false, channels: quiet }, customers: { page: false, who: false, channels: quiet } },
  // Told only when no reissue or cancel follows within a sitting (core/notifications.ts, readyEvents).
  { key: 'invoice_voided', steps: ['void_invoice'], team: { page, office: true, drivers: false, channels: ['in_app'] }, customers: { page: false, who: false, channels: quiet } },
  {
    key: 'invoice_corrected',
    steps: ['open_revision', 'reissue_invoice', 'revise_invoice'],
    team: { page, office: true, drivers: false, channels: ['in_app'] },
    customers: { page: false, who: false, channels: quiet },
  },
  { key: 'delivered', steps: ['record_delivery'], team: { page, office: true, drivers: false, channels: ['in_app'] }, customers: { page, who: false, channels: ['in_app', 'email'] } },
  // The clock's: an order not delivered once its day is over; the customers' copy off at first (owner, 2026-12-08).
  { key: 'delivery_late', steps: [], team: { office: true, drivers: true, channels: ['in_app', 'push'] }, customers: { channels: quiet } },
  { key: 'signed_for_you', steps: [], customers: { channels: notify } },
  { key: 'payment', steps: ['payment_applied'], team: { page, office: false, drivers: false, channels: quiet }, customers: { page: false, who: false, channels: quiet } },
  { key: 'payment_taken_off', steps: ['payment_reversed'], team: { page, office: false, drivers: false, channels: quiet }, customers: { page: false, who: false, channels: quiet } },
  { key: 'credit', steps: ['credit_memo_issued'], team: { page, office: false, drivers: false, channels: quiet }, customers: { page: false, who: false, channels: quiet } },
  { key: 'credit_voided', steps: ['credit_memo_voided'], team: { page, office: false, drivers: false, channels: quiet }, customers: { page: false, who: false, channels: quiet } },
  // The clock's: an invoice the day it falls overdue, then each week while owed; to billing contacts, off at first.
  { key: 'payment_overdue', steps: [], team: { office: true, drivers: false, channels: ['in_app'] }, customers: { channels: quiet }, billing: true },
  // Off for the team too at first: a business paid monthly has many invoices overdue at once, each told weekly.
  { key: 'payment_still_overdue', steps: [], team: { office: true, drivers: false, channels: quiet }, customers: { channels: quiet }, billing: true },
  { key: 'not_invoiced', steps: [], team: { office: true, drivers: false, channels: ['in_app'] } },
  { key: 'order_reminder', steps: [], customers: { channels: notify } },
  { key: 'favorite_ready', steps: [], customers: { channels: ['in_app', 'push'] } },
  // A favorite that sends on its own: told it does, an hour before each send, held and asked, not sent. By email too, as an order is.
  { key: 'scheduled_send', steps: [], customers: { channels: ['in_app', 'email', 'push'] } },
  // Team and account (owner, 2026-12-08): to whoever manages them, in the app and by email at first.
  { key: 'team_member_added', steps: ['add_member'], team: { channels: ['in_app', 'email'] }, heardBy: 'team.manage' },
  { key: 'team_member_removed', steps: ['remove_member'], team: { channels: ['in_app', 'email'] }, heardBy: 'team.manage' },
  { key: 'role_changed', steps: ['save_role', 'remove_role'], team: { channels: ['in_app', 'email'] }, heardBy: 'team.manage' },
  { key: 'person_role_changed', steps: ['set_member_role', 'change_member'], team: { channels: ['in_app', 'email'] }, heardBy: 'team.manage' },
  { key: 'account_key_changed', steps: ['add_business_secret', 'replace_business_secret'], team: { channels: ['in_app', 'email'] }, heardBy: 'settings.manage' },
  { key: 'messaging_changed', steps: ['set_business_messaging'], team: { channels: ['in_app', 'email'] }, heardBy: 'settings.manage' },
]

const byKey = new Map(eventDefinitions.map((definition) => [definition.key, definition]))
const byStep = new Map(eventDefinitions.flatMap((definition) => definition.steps.map((step) => [step, definition.key] as const)))

export const definitionOf = (event: OrderEvent): EventDefinition => byKey.get(event) as EventDefinition
/** The event an audit action belongs to, if any. */
export const eventOfStep = (action: string): OrderEvent | undefined => byStep.get(action)
/** The events a side lists, in order. */
export const eventsOf = (side: Side): EventDefinition[] => eventDefinitions.filter((definition) => definition[side] !== undefined)

/** Whether a setting is one a side's event has: a reminder has no order page, the team no Show who. */
export function hasSetting(event: OrderEvent, side: Side, setting: EventSetting): boolean {
  const start = definitionOf(event)[side]
  if (!start) return false
  if (setting === 'page') return start.page !== undefined
  if (setting === 'who') return side === 'customers' && start.who !== undefined
  if (setting === 'office' || setting === 'drivers') return side === 'team' && start[setting] !== undefined
  return true
}

/** The app's starting value for one setting. */
export function appStart(event: OrderEvent, side: Side, setting: EventSetting): boolean {
  const start = definitionOf(event)[side]
  if (!start) return false
  if (setting === 'page' || setting === 'who' || setting === 'office' || setting === 'drivers') return start[setting] ?? false
  return start.channels.includes(setting)
}

export const levels = ['business', 'client', 'location'] as const
export type Level = (typeof levels)[number]

/** One answer a level gives. */
export interface EventValue {
  side: Side
  event: OrderEvent
  setting: EventSetting
  value: boolean
}

/** The answers of each level above and at the one asked, nearest last: business, then client, then location. */
export type EventChain = readonly { level: Level; values: readonly EventValue[] }[]

export interface Resolved {
  value: boolean
  /** Where it comes from: the app's starting value, or the level that set it. */
  from: 'app' | Level
}

/** One setting, through the chain: the nearest level that set it, else the app's starting value. */
export function resolve(chain: EventChain, side: Side, event: OrderEvent, setting: EventSetting): Resolved {
  for (let index = chain.length - 1; index >= 0; index -= 1) {
    const step = chain[index] as EventChain[number]
    const own = step.values.find((value) => value.side === side && value.event === event && value.setting === setting)
    if (own) return { value: own.value, from: step.level }
  }
  return { value: appStart(event, side, setting), from: 'app' }
}

/** What a level shows for a setting: its own answer, if it gave one, and what it would follow without it. */
export interface Cell {
  own?: boolean
  inherited: Resolved
  value: boolean
}

/** Whom a level is for: the business's own, a client's, or one location's. */
export interface EventPlace {
  clientId?: string
  locationId?: string
}

/** "Tell everyone at the location": the level's own answer and what it follows. */
export interface TellEveryone {
  own: boolean | null
  inherited: boolean
}

export interface EventLevelView {
  level: Level
  /** The levels from the business down to the one asked, nearest last. */
  chain: EventChain
  everyone: TellEveryone
}

/** A level's own answer changed, or cleared with null to follow the level above again. */
export type EventChange = Omit<EventValue, 'value'> & { value: boolean | null }

/** A screen's cell: the level's own answer over what the levels above it give. The chain ends with the level shown. */
export function cellOf(chain: EventChain, side: Side, event: OrderEvent, setting: EventSetting): Cell {
  const inherited = resolve(chain.slice(0, -1), side, event, setting)
  const shown = chain.at(-1)
  const own = shown?.values.find((value) => value.side === side && value.event === event && value.setting === setting)?.value
  return { ...(own === undefined ? {} : { own }), inherited, value: own ?? inherited.value }
}

/** One person's choice on a channel for an event. */
export interface EventChoice {
  event: OrderEvent
  channel: EventChannel
  on: boolean
}

/**
 * Whether a person hears of an event on a channel. The level must have the channel on. Then their
 * own choice, if they made one; else In-app and Email reach them when the event goes to them (the
 * team's group, or a customer the location tells), and SMS, WhatsApp and Push wait for them to turn
 * them on. A person may so take an event that does not go to them.
 */
export function personHears(levelOn: boolean, channel: EventChannel, goesToThem: boolean, choice?: boolean): boolean {
  if (!levelOn) return false
  return choice ?? (goesToThem && !optInChannels.includes(channel))
}

/** One channel of an event as a person sees it in their Preferences. */
export interface PersonChannel {
  channel: EventChannel
  /** The level has it on: the person may hear it there. */
  allowed: boolean
  /** Whether they hear it now. */
  on: boolean
  /** Their own choice, if they made one. */
  own?: boolean
}

export interface PersonEvent {
  event: OrderEvent
  /** It goes to them without their asking: their team group, or a customer's own location. */
  goesToYou: boolean
  channels: PersonChannel[]
}

/**
 * What a person may choose: each event of their side with a channel on at one of their levels at
 * least (a customer's locations, each through its client and the business), and how each stands
 * for them now. A team person's group is the office or the drivers; `held`, their permissions.
 */
export function personEvents(side: Side, group: TeamGroup | undefined, chains: readonly EventChain[], choices: readonly EventChoice[], held: readonly string[] = []): PersonEvent[] {
  // What goes to a client's billing contacts is not a customer's own to choose; the team's and the
  // account's only for whoever manages them.
  const theirs = (definition: EventDefinition) => (side === 'team' ? definition.heardBy === undefined || held.includes(definition.heardBy) : !definition.billing)
  return eventsOf(side).filter(theirs).flatMap(({ key, heardBy }) => {
    const goesToYou = side === 'customers' || heardBy !== undefined ? true : chains.some((chain) => group !== undefined && resolve(chain, side, key, group).value)
    const channels = eventChannels.map((channel) => {
      const allowed = chains.some((chain) => resolve(chain, side, key, channel).value)
      const own = choices.find((choice) => choice.event === key && choice.channel === channel)?.on
      return { channel, allowed, on: personHears(allowed, channel, goesToYou, own), ...(own === undefined ? {} : { own }) }
    })
    return channels.some((channel) => channel.allowed) ? [{ event: key, goesToYou, channels }] : []
  })
}

/**
 * The history's steps whose events name them otherwise: the money steps are told by what the
 * ledger records (`order_history`), one notice per order a payment reached or left.
 */
export const stepAliases: Readonly<Record<string, string>> = {
  record_payment: 'payment_applied',
  apply_payment: 'payment_applied',
  reverse_payment: 'payment_reversed',
  reverse_application: 'payment_reversed',
  issue_credit_memo: 'credit_memo_issued',
  void_credit_memo: 'credit_memo_voided',
}

/**
 * The history's steps that tell no one, and why (owner, 2026-12-08). Every step the database names
 * (`private.audit_action_ok`) is an event's step or is here: a test fails on one that is neither.
 */
export const quietSteps: Readonly<Record<string, string>> = {
  handle_look: 'The office marks an order looked at; its inbox shows it.',
  print_invoice: 'Printing tells no one; the printer shows it.',
  see_as_customer: 'Looking as a customer changes nothing.',
  opening_balance: 'Set once, when the business starts on the app.',
  prepare_statement: 'Statements tell through their own run: ready, sent or failed.',
  send_statement: 'Statements tell through their own run: ready, sent or failed.',
  cancel_statement: 'Statements tell through their own run: ready, sent or failed.',
  set_location_role: 'A customer’s role at a location: managed under Clients.',
  set_person_channels: 'A person’s own ways of being told.',
  add_client_member: 'A customer’s people: managed under Clients.',
  change_client_member: 'A customer’s people: managed under Clients.',
  change_settings: 'A setting saved: the screen says so, and the history keeps who.',
  save_delivery_times: 'A setting saved: the screen says so, and the history keeps who.',
  save_event_settings: 'A setting saved: the screen says so, and the history keeps who.',
  save_tell_everyone: 'A setting saved: the screen says so, and the history keeps who.',
  save_client: 'Clients and locations: whoever manages them sees the change.',
  save_client_settings: 'Clients and locations: whoever manages them sees the change.',
  change_billing_contacts: 'Clients and locations: whoever manages them sees the change.',
  save_signing_choices: 'Clients and locations: whoever manages them sees the change.',
  save_location: 'Clients and locations: whoever manages them sees the change.',
  assign_price_list: 'Prices: whoever sets them sees the change.',
  move_stop_for_day: 'A stop moved for one day: Load and the route show it.',
  save_product: 'The catalog: whoever manages it sees the change.',
  import_products: 'The catalog: whoever manages it sees the change.',
  request_product_photo: 'Product photos tell through their own run: ready or failed.',
  finish_product_photo: 'Product photos tell through their own run: ready or failed.',
  answer_product_photo: 'The catalog: whoever manages it sees the change.',
  set_product_photo: 'The catalog: whoever manages it sees the change.',
  remove_product_photo: 'The catalog: whoever manages it sees the change.',
  save_price_list: 'Prices: whoever sets them sees the change.',
  remove_price_list: 'Prices: whoever sets them sees the change.',
  set_prices: 'Prices: whoever sets them sees the change.',
  save_price: 'Prices: a price set while changing an order, told with the order’s change.',
  save_route: 'Routes: Load and the route show them.',
  remove_route: 'Routes: Load and the route show them.',
  set_route_stops: 'Routes: Load and the route show them.',
  set_day_driver: 'Routes: Load and the route show them.',
  save_printer: 'Printers: whoever manages them sees the change.',
  remove_printer: 'Printers: whoever manages them sees the change.',
}
