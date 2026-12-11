/**
 * Every business setting, described once: its value, its default, what opens it, the levels that
 * may set it (business, then a client, then a location), who may change it, whether it asks
 * before saving, and whether a business needs it before it takes orders. The settings screens,
 * the setup card, the server and an AI agent's tools all read this one list, so they agree.
 *
 * Pure, no I/O. Which table and column holds each value is the server's business, not this file's.
 */

import * as z from 'zod'

import { checkedAddress } from './address.ts'
import { featureDefaults } from './customerFeatures.ts'
import { appBrand } from './appBrand.ts'
import { barStyles, bottomBars } from './barColors.ts'
import { readableGround, textChoices } from './contrast.ts'
import { fonts, shapes } from './brandStyle.ts'
import { deliverySetting } from './deliverySetting.ts'
import { neutralTones } from './neutrals.ts'
import { requiredPhone } from './phone.ts'
import { arrivals, reasonList, usualSigning } from './signing.ts'
import { actionReasonList, usualOtherRules } from './actionReasons.ts'
import { actionTints, cardSetting, depths, fieldStyles, glassSetting, pictureCardSetting } from './surfaces.ts'
import type { Channel } from './notifications.ts'
import { isTerms, paymentDefaults, paymentMethods, statementAttachments, statementCopies, statementGroupings, statementIncludes, statementSendings, usualStatementCopies } from './payments.ts'

/** In the order the settings list them. Signing and what clients see come after going live. Roles, clients and routes hold no settings: their own screens keep them. */
export const sectionIds = ['business', 'brand', 'orders', 'invoices', 'payments', 'deliveries', 'users', 'roles', 'clients', 'routes', 'products', 'prices', 'printers', 'events', 'signing'] as const
export type SectionId = (typeof sectionIds)[number]

/** Where a value may be set; a narrower one wins over a wider one. */
export type Level = 'business' | 'client' | 'location'
/** Who may change it: the business's office, or Stellara setting a business up. */
export type Editor = 'admin' | 'platform'

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const text = (max: number) => z.string().trim().min(1).max(max)
const path = z.string().min(1).max(300)

/** The business's images: a logo and a wordmark for light screens and for dark ones, and the app icon. */
export const brandImages = ['logo', 'logoDark', 'wordmark', 'wordmarkDark', 'icon'] as const
export type BrandImage = (typeof brandImages)[number]

interface Spec {
  section: SectionId
  schema: z.ZodType
  /** Absent: not set until someone sets it. */
  default?: unknown
  levels: readonly Level[]
  editors: readonly Editor[]
  /** Shows what will change and asks before saving: about money or numbering. */
  risky?: boolean
  /** Needed before the business takes orders, when it shows. */
  required?: boolean
  /** May be cleared (a value of null), so the default applies again: Stellara's look for a brand setting. */
  clearable?: boolean
  /** Shown only when this holds; a hidden setting keeps its value and is never missing. */
  shownWhen?: (get: (key: string) => unknown) => boolean
}

const office: readonly Editor[] = ['admin', 'platform']

const business: readonly Level[] = ['business']

const specs = {
  'business.name': { section: 'business', schema: text(120), levels: business, editors: office, required: true },
  'business.address': { section: 'business', schema: z.array(text(120)).min(1).max(4), levels: business, editors: office, required: true },
  /** The address checked against Google, saved with the lines; cleared when the address is typed by hand. */
  'business.addressPlace': { section: 'business', schema: checkedAddress, levels: business, editors: office, clearable: true },
  'business.phone': { section: 'business', schema: requiredPhone, levels: business, editors: office, required: true },
  'business.email': { section: 'business', schema: z.email().max(254), levels: business, editors: office, required: true },
  'business.timeZone': { section: 'business', schema: text(64), default: 'America/New_York', levels: business, editors: office },
  'business.documentLanguage': { section: 'business', schema: z.enum(['en', 'es']), default: 'en', levels: ['business', 'client'], editors: office },

  'brand.primary': { section: 'brand', schema: hex, default: appBrand.primary, levels: business, editors: office, clearable: true },
  /** The secondary color: the chosen tab and links (the main color marks those until it shows on a light page). */
  'brand.bar': { section: 'brand', schema: hex, default: appBrand.bar, levels: business, editors: office, clearable: true },
  /** Words and icons on the main color, and on the secondary color: worked out (auto), or always white or black. */
  'brand.primaryText': { section: 'brand', schema: z.enum(textChoices), default: appBrand.primaryText, levels: business, editors: office },
  'brand.secondaryText': { section: 'brand', schema: z.enum(textChoices), default: appBrand.secondaryText, levels: business, editors: office },
  /** The bars' color: the page's own (neutral), the main color, or `brand.barColor`. */
  'brand.barStyle': { section: 'brand', schema: z.enum(barStyles), default: appBrand.barStyle, levels: business, editors: office },
  'brand.barColor': { section: 'brand', schema: hex, default: appBrand.barColor, levels: business, editors: office, clearable: true },
  /** The bottom toolbar on a phone: the page's own color, or the same as the top bar. */
  'brand.bottomBar': { section: 'brand', schema: z.enum(bottomBars), default: appBrand.bottomBar, levels: business, editors: office },
  /** The page's background in light appearance; dark and high contrast keep their own. Light enough for the page's text to read. */
  'brand.background': { section: 'brand', schema: hex.refine((value) => readableGround(value)), default: appBrand.background, levels: business, editors: office, clearable: true },
  /** How the greys lean: toward the business's colors (auto), not at all, warm, cool, or toward `brand.greyColor` (custom). */
  'brand.neutral': { section: 'brand', schema: z.enum(neutralTones), default: appBrand.neutral, levels: business, editors: office },
  /** The color whose hue the greys take when they lean custom. */
  'brand.greyColor': { section: 'brand', schema: hex, default: appBrand.greyColor, levels: business, editors: office, clearable: true },
  /** The surfaces (`./surfaces.ts`): each glass panel's opacity and blur, the cards, the text fields, the buttons' lift. */
  'brand.glass': { section: 'brand', schema: glassSetting, default: appBrand.glass, levels: business, editors: office },
  'brand.card': { section: 'brand', schema: cardSetting, default: appBrand.card, levels: business, editors: office },
  /** Picture cards, each its own look apart from the other cards (owner, 2026-12-12). */
  'brand.productCard': { section: 'brand', schema: pictureCardSetting, default: {}, levels: business, editors: office },
  'brand.favoriteCard': { section: 'brand', schema: pictureCardSetting, default: {}, levels: business, editors: office },
  'brand.fieldStyle': { section: 'brand', schema: z.enum(fieldStyles), default: appBrand.fieldStyle, levels: business, editors: office },
  'brand.buttonDepth': { section: 'brand', schema: z.enum(depths), default: appBrand.buttonDepth, levels: business, editors: office },
  /** The top bar's shadow on the screen under it. */
  'brand.topBarDepth': { section: 'brand', schema: z.enum(depths), default: appBrand.topBarDepth, levels: business, editors: office },
  /** The top bar flat, without its shadow, until something scrolls under it. */
  'brand.topBarFlatAtRest': { section: 'brand', schema: z.boolean(), default: appBrand.topBarFlatAtRest, levels: business, editors: office },
  /** The Action Center's tint: Auto (the app's appearance), Light or Dark glass. */
  'brand.actionsTint': { section: 'brand', schema: z.enum(actionTints), default: appBrand.actionsTint, levels: business, editors: office },
  /** The corners of buttons, cards and fields. */
  'brand.shape': { section: 'brand', schema: z.enum(shapes), default: appBrand.shape, levels: business, editors: office },
  /** The font: the phone's own, or one the app carries. */
  'brand.font': { section: 'brand', schema: z.enum(fonts), default: appBrand.font, levels: business, editors: office },
  'brand.logo': { section: 'brand', schema: path, levels: business, editors: office, clearable: true },
  'brand.logoDark': { section: 'brand', schema: path, levels: business, editors: office, clearable: true },
  'brand.wordmark': { section: 'brand', schema: path, levels: business, editors: office, clearable: true },
  'brand.wordmarkDark': { section: 'brand', schema: path, levels: business, editors: office, clearable: true },
  'brand.icon': { section: 'brand', schema: path, levels: business, editors: office, clearable: true },
  /** The name under the app's icon on a phone; the first word of the business's name until set. */
  'brand.appName': { section: 'brand', schema: text(12), levels: business, editors: office, clearable: true },
  /** A small photo beside each product on the office's, the driver's and the customer's screens. */
  'brand.productPhotos': { section: 'brand', schema: z.boolean(), default: true, levels: business, editors: office },

  'invoices.numbering': { section: 'invoices', schema: z.enum(['shared', 'per_client']), default: 'shared', levels: business, editors: office, risky: true },
  'invoices.firstNumber': {
    section: 'invoices',
    schema: z.number().int().positive().max(999_999_999),
    levels: business,
    editors: office,
    risky: true,
    required: true,
    shownWhen: (get) => get('invoices.numbering') === 'shared',
  },
  'invoices.clientPrefix': {
    section: 'invoices',
    schema: z.string().trim().regex(/^[A-Z0-9]{1,6}$/),
    levels: ['client'],
    editors: office,
    risky: true,
    shownWhen: (get) => get('invoices.numbering') === 'per_client',
  },
  'invoices.waitMinutes': { section: 'invoices', schema: z.number().int().min(0).max(5), default: 2, levels: business, editors: office },
  'invoices.pacaNotice': { section: 'invoices', schema: z.string().max(1200), default: '', levels: business, editors: office, risky: true },
  'invoices.correctionMethod': { section: 'invoices', schema: z.enum(['void_and_replace', 'revise', 'ask']), default: 'void_and_replace', levels: business, editors: office, risky: true },
  // The business's own reasons to cancel an order and to void or revise an invoice, Other always
  // last; unset, the app's usual ones in the person's language. Whether Other needs words.
  /** The number the next order takes; never back over one already used (the server checks). */
  'orders.nextNumber': { section: 'orders', schema: z.number().int().positive().max(999_999_999), levels: business, editors: office, risky: true },
  'reasons.cancel': { section: 'orders', schema: actionReasonList, levels: business, editors: office },
  'reasons.cancelOtherWords': { section: 'orders', schema: z.boolean(), default: usualOtherRules.cancelOtherWords, levels: business, editors: office },
  // What customers may use beyond placing an order (customerFeatures.ts); a client may differ. A
  // feature whose need is off is off too: a schedule is a favorite's, sending on its own a schedule's.
  'customers.favorites': { section: 'orders', schema: z.boolean(), default: featureDefaults.favorites, levels: ['business', 'client'], editors: office },
  'customers.reminders': { section: 'orders', schema: z.boolean(), default: featureDefaults.reminders, levels: ['business', 'client'], editors: office },
  'customers.schedules': { section: 'orders', schema: z.boolean(), default: featureDefaults.schedules, levels: ['business', 'client'], editors: office, shownWhen: (get) => get('customers.favorites') !== false },
  'customers.autoSend': { section: 'orders', schema: z.boolean(), default: featureDefaults.autoSend, levels: ['business', 'client'], editors: office, shownWhen: (get) => get('customers.favorites') !== false && get('customers.schedules') !== false },
  'customers.pictureView': { section: 'orders', schema: z.boolean(), default: featureDefaults.pictureView, levels: ['business', 'client'], editors: office },
  'customers.suggestFavorites': { section: 'orders', schema: z.boolean(), default: featureDefaults.suggestFavorites, levels: ['business', 'client'], editors: office, shownWhen: (get) => get('customers.favorites') !== false },
  'reasons.correction': { section: 'invoices', schema: actionReasonList, levels: business, editors: office },
  'reasons.correctionOtherWords': { section: 'invoices', schema: z.boolean(), default: usualOtherRules.correctionOtherWords, levels: business, editors: office },

  // Payments and statements (payments-spec.md, section 7). Terms move the due dates of invoices still
  // owed, and sending on its own emails clients, so both ask first. A client may have its own terms,
  // grouping, receipts and what its people see (on its page).
  'payments.terms': { section: 'payments', schema: z.number().refine(isTerms), default: paymentDefaults.terms, levels: ['business', 'client'], editors: office, risky: true },
  'payments.methods': {
    section: 'payments',
    schema: z.array(z.enum(paymentMethods)).min(1).max(paymentMethods.length).refine((methods) => new Set(methods).size === methods.length),
    default: [...paymentDefaults.methods],
    levels: business,
    editors: office,
  },
  /** The day of the month statements are prepared, or off: prepared only on request. */
  'statements.day': { section: 'payments', schema: z.union([z.number().int().min(1).max(28), z.literal('off')]), default: 1, levels: business, editors: office },
  'statements.sending': { section: 'payments', schema: z.enum(statementSendings), default: 'review', levels: business, editors: office, risky: true },
  'statements.includes': { section: 'payments', schema: z.enum(statementIncludes), default: 'owed', levels: business, editors: office },
  'statements.grouping': { section: 'payments', schema: z.enum(statementGroupings), default: 'client', levels: ['business', 'client'], editors: office },
  'statements.copyTo': { section: 'payments', schema: statementCopies, default: usualStatementCopies, levels: business, editors: office },
  'statements.attach': { section: 'payments', schema: z.enum(statementAttachments), default: 'both', levels: business, editors: office },
  'payments.receipts': { section: 'payments', schema: z.boolean(), default: true, levels: ['business', 'client'], editors: office },
  'payments.customersSee': { section: 'payments', schema: z.boolean(), default: false, levels: ['business', 'client'], editors: office },
  'accountant.email': { section: 'payments', schema: z.email().max(254), levels: business, editors: office, clearable: true },

  'deliveries.weekdays': { section: 'deliveries', schema: z.array(z.number().int().min(0).max(6)).min(1).max(7), levels: business, editors: office, required: true },
  'deliveries.times': { section: 'deliveries', schema: deliverySetting, levels: business, editors: office },
  'deliveries.cutoff': { section: 'deliveries', schema: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), levels: business, editors: office },

  'printers.automatic': { section: 'printers', schema: z.boolean(), default: false, levels: business, editors: office },

  // Set on the business, changed for one client or one location where it differs (their pages, next).
  'signing.clientSigns': { section: 'signing', schema: z.boolean(), default: true, levels: ['business', 'client'], editors: office },
  // The question before the signature, the business's own reasons, and checking the items: a client or a location may answer for itself.
  'signing.arrival': { section: 'signing', schema: z.enum(arrivals), default: usualSigning.arrival, levels: ['business', 'client', 'location'], editors: office },
  'signing.reasons': { section: 'signing', schema: reasonList, default: usualSigning.reasons, levels: ['business', 'client', 'location'], editors: office },
  'signing.checkItems': { section: 'signing', schema: z.boolean(), default: usualSigning.checkItems, levels: ['business', 'client', 'location'], editors: office },
  // A line not ticked says short, damaged or refused, and why; else it is kept as not ticked.
  'signing.problemTypes': { section: 'signing', schema: z.boolean(), default: usualSigning.problemTypes, levels: business, editors: office },

  // Which channels the business sends on at all: it pays for texts and WhatsApp. In-app is always on; each person's own are set on them.
  'channels.email': { section: 'events', schema: z.boolean(), default: true, levels: business, editors: office },
  'channels.push': { section: 'events', schema: z.boolean(), default: true, levels: business, editors: office },
  'channels.sms': { section: 'events', schema: z.boolean(), default: true, levels: business, editors: office },
  'channels.whatsapp': { section: 'events', schema: z.boolean(), default: true, levels: business, editors: office },
} satisfies Record<string, Spec>

export type SettingKey = keyof typeof specs
export const settingKeys = Object.keys(specs) as SettingKey[]
export const settingSpecs: Readonly<Record<SettingKey, Spec>> = specs

/** What is set, at each level that applies; a key absent is not set there. */
export interface SettingValues {
  business: Partial<Record<SettingKey, unknown>>
  client?: Partial<Record<SettingKey, unknown>>
  location?: Partial<Record<SettingKey, unknown>>
}

/** The value in force: the location's, else the client's, else the business's, else the default. Only levels the setting allows count. */
export function resolve(values: SettingValues, key: SettingKey): unknown {
  const spec = settingSpecs[key]
  for (const level of ['location', 'client', 'business'] as const) {
    const set = values[level]?.[key]
    if (spec.levels.includes(level) && set !== undefined) return set
  }
  return spec.default
}

const getter = (values: SettingValues) => (key: string) => (key in settingSpecs ? resolve(values, key as SettingKey) : undefined)

/** Whether a setting applies, given the others. */
export function isShown(values: SettingValues, key: SettingKey): boolean {
  return settingSpecs[key].shownWhen?.(getter(values)) ?? true
}

/** What the business's lists hold, for what lists make required. */
export interface SettingFacts {
  officeUsers: number
}

export interface SectionState {
  id: SectionId
  /** The settings it shows now, in order. */
  shown: SettingKey[]
  /** Needed before taking orders and not yet set. */
  missing: SettingKey[]
  /** A list it needs is empty ("users": nobody in the office). */
  emptyList: boolean
}

const isEmpty = (value: unknown) => value === undefined || value === '' || (Array.isArray(value) && value.length === 0)

/** Each section as it stands for the business: what shows, and what it still needs. */
export function sectionStates(values: SettingValues, facts: SettingFacts): SectionState[] {
  const atBusiness: SettingValues = { business: values.business }
  return sectionIds.map((id) => {
    const keys = settingKeys.filter((key) => settingSpecs[key].section === id && settingSpecs[key].levels.includes('business'))
    const shown = keys.filter((key) => isShown(atBusiness, key))
    const missing = shown.filter((key) => settingSpecs[key].required && isEmpty(resolve(atBusiness, key)))
    return { id, shown, missing, emptyList: id === 'users' && facts.officeUsers === 0 }
  })
}

/** The sections a business must complete before taking orders: those with a required setting, and Users. */
const needingSections = new Set<SectionId>(['users', ...settingKeys.filter((key) => settingSpecs[key].required).map((key) => settingSpecs[key].section)])

/** The setup card: how many of the sections that need something are done, and the next thing to do. */
export function setupProgress(states: readonly SectionState[]): { done: number; total: number; next?: { section: SectionId; key?: SettingKey } } {
  const needing = states.filter((state) => needingSections.has(state.id))
  const open = needing.filter((state) => state.missing.length > 0 || state.emptyList)
  const [first] = open
  return {
    done: needing.length - open.length,
    total: needing.length,
    ...(first ? { next: { section: first.id, ...(first.missing[0] ? { key: first.missing[0] } : {}) } } : {}),
  }
}

export interface SettingChange {
  key: SettingKey
  value: unknown
  /** Where it is set; the business unless said. */
  level?: Level
}

export type ChangeRefusal = 'unknown' | 'not_allowed' | 'wrong_level' | 'invalid' | 'not_shown'

export type ChangePlan =
  | {
      ok: true
      key: SettingKey
      level: Level
      from: unknown
      /** Undefined when the change clears the setting. */
      to: unknown
      /** Ask before saving: it is about money or numbering. */
      confirm: boolean
      /** Settings this change brings into view, or takes out of it. */
      opens: SettingKey[]
      hides: SettingKey[]
    }
  | { ok: false; refusal: ChangeRefusal }

/**
 * Checks a proposed change before anything is written, and says what it will do: the screen
 * shows it before a risky save, an agent proposes it, and the server writes only what passes.
 */
export function planChange(values: SettingValues, change: SettingChange, editor: Editor): ChangePlan {
  if (!(change.key in settingSpecs)) return { ok: false, refusal: 'unknown' }
  const spec = settingSpecs[change.key]
  const level = change.level ?? 'business'
  if (!spec.editors.includes(editor)) return { ok: false, refusal: 'not_allowed' }
  if (!spec.levels.includes(level)) return { ok: false, refusal: 'wrong_level' }
  if (!isShown(values, change.key)) return { ok: false, refusal: 'not_shown' }
  // Null clears a setting that may be cleared; its default applies again.
  const clearing = change.value === null && spec.clearable === true
  const parsed = clearing ? { success: true as const, data: undefined } : spec.schema.safeParse(change.value)
  if (!parsed.success) return { ok: false, refusal: 'invalid' }

  const after: SettingValues = { ...values, [level]: { ...values[level], [change.key]: parsed.data } }
  const shownBefore = settingKeys.filter((key) => key !== change.key && isShown(values, key))
  const shownAfter = settingKeys.filter((key) => key !== change.key && isShown(after, key))
  return {
    ok: true,
    key: change.key,
    level,
    from: values[level]?.[change.key] ?? (level === 'business' ? spec.default : undefined),
    to: parsed.data,
    confirm: spec.risky === true,
    opens: shownAfter.filter((key) => !shownBefore.includes(key)),
    hides: shownBefore.filter((key) => !shownAfter.includes(key)),
  }
}

/** The channels a business may switch; in-app is always on. */
export const switchableChannels = ['email', 'push', 'sms', 'whatsapp'] as const satisfies readonly Channel[]
export type SwitchableChannel = (typeof switchableChannels)[number]

/** For each channel, whether the business sends on it. */
export type ChannelSwitches = Record<SwitchableChannel, boolean>

/** The business's channel switches as they stand, its own answers over the app's defaults. */
export function channelSwitchesOf(values: SettingValues): ChannelSwitches {
  const on = (channel: SwitchableChannel) => resolve(values, `channels.${channel}`) === true
  return { email: on('email'), push: on('push'), sms: on('sms'), whatsapp: on('whatsapp') }
}

/**
 * The business's channel answers as they are kept ("email": true, "sms": false),
 * read as settings. One that does not pass its setting's check is left out, so the default applies.
 */
export function channelValuesFrom(kept: unknown): SettingValues['business'] {
  if (typeof kept !== 'object' || kept === null) return {}
  const values: SettingValues['business'] = {}
  for (const [name, value] of Object.entries(kept)) {
    const key = `channels.${name}`
    if (!(key in settingSpecs) || !settingSpecs[key as SettingKey].schema.safeParse(value).success) continue
    values[key as SettingKey] = value
  }
  return values
}
