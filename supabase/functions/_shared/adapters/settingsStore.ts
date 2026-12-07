/**
 * A business's settings in Supabase: read with the person's own rights, saved with the server's
 * key for that person, whose place in the office the database checks again. The one place that
 * knows which column holds which setting.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { keptActionReasons } from '../core/actionReasons.ts'
import { checkedAddress } from '../core/address.ts'
import { chefEvents } from '../core/notifications.ts'
import { channelValuesFrom, type SettingKey, settingSpecs } from '../core/settings.ts'
import { RefusedError } from '../core/orderInput.ts'
import { arrivals, keptReasons } from '../core/signing.ts'
import type { BusinessValues, SettingsStore } from '../use-cases/settings.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const staffRows = z.array(z.object({ id: z.string(), roles: z.object({ permissions: z.array(z.string()) }) }))
const placeRows = z.array(z.object({ business_id: z.string() }))
const branding = z.object({ primary: z.string().optional(), bar: z.string().optional(), primaryText: z.string().optional(), secondaryText: z.string().optional(), barStyle: z.string().optional(), barColor: z.string().optional(), bottomBar: z.string().optional(), neutral: z.string().optional(), greyColor: z.string().optional(), glass: z.unknown().optional(), card: z.unknown().optional(), fieldStyle: z.string().optional(), buttonDepth: z.string().optional(), topBarDepth: z.string().optional(), topBarFlatAtRest: z.boolean().optional(), actionsTint: z.string().optional(), shape: z.string().optional(), font: z.string().optional(), background: z.string().optional(), logoPath: z.string().optional(), logoDarkPath: z.string().optional(), wordmarkPath: z.string().optional(), wordmarkDarkPath: z.string().optional(), iconPath: z.string().optional(), appName: z.string().optional(), productPhotos: z.boolean().optional() }).catch({})
const businessRow = z.object({
  name: z.string(),
  address: z.array(z.string()),
  address_place: checkedAddress.nullable().catch(null),
  phone: z.string(),
  email: z.string(),
  time_zone: z.string(),
  default_document_language: z.string(),
  branding,
  delivery_weekdays: z.array(z.number()),
  delivery_times: z.unknown(),
  order_cutoff: z.string().nullable(),
  client_signing: z.boolean(),
  signing: z.object({ arrival: z.enum(arrivals).optional(), reasons: keptReasons.optional(), checkItems: z.boolean().optional(), problemTypes: z.boolean().optional() }).catch({}),
  client_sees_changes: z.boolean(),
  client_notify_everyone: z.boolean(),
  tell_signer: z.boolean(),
  onboarded_at: z.string().nullable(),
  business_settings: z.object({
    numbering: z.string(),
    next_invoice_number: z.number().nullable(),
    next_order_number: z.number(),
    invoice_wait_minutes: z.number(),
    invoice_options: z.object({ pacaNotice: z.string().optional() }).catch({}),
    correction_method: z.string(),
    print_automatically: z.boolean(),
    drivers_may_invoice: z.boolean(),
    notification_options: z.object({ channels: z.unknown().optional() }).catch({}),
    reasons: keptActionReasons,
    // Terms, methods, receipts and what customers see; the statement settings under statements. A key missing is its default.
    payments: z.record(z.string(), z.unknown()).catch({}),
    accountant: z.object({ email: z.string().optional() }).catch({}),
  }),
})

/** The payment and statement settings as kept: payments.terms as terms, statements.day under statements as day. */
function paymentValuesOf(kept: Record<string, unknown>): BusinessValues {
  const statements = typeof kept.statements === 'object' && kept.statements !== null ? (kept.statements as Record<string, unknown>) : {}
  const keys = Object.keys(settingSpecs) as SettingKey[]
  return Object.fromEntries(
    keys.flatMap((key) => {
      const [group, name] = key.split('.') as [string, string]
      const value = group === 'payments' ? kept[name] : group === 'statements' ? statements[name] : undefined
      return value === undefined ? [] : [[key, value]]
    }),
  )
}

/** An empty text is a setting not yet made, so the setup card can see it missing. */
const given = (text: string) => (text.trim() === '' ? undefined : text)

const allowanceRows = z.array(z.object({ event: z.string(), allowed: z.boolean() }))

function valuesOf(row: z.infer<typeof businessRow>): BusinessValues {
  const settings = row.business_settings
  return {
    'business.name': given(row.name),
    'business.address': row.address.filter((line) => line.trim() !== ''),
    ...(row.address_place ? { 'business.addressPlace': row.address_place } : {}),
    'business.phone': given(row.phone),
    'business.email': given(row.email),
    'business.timeZone': row.time_zone,
    'business.documentLanguage': row.default_document_language,
    'brand.primary': row.branding.primary,
    'brand.bar': row.branding.bar,
    'brand.primaryText': row.branding.primaryText,
    'brand.secondaryText': row.branding.secondaryText,
    'brand.barStyle': row.branding.barStyle,
    'brand.barColor': row.branding.barColor,
    'brand.bottomBar': row.branding.bottomBar,
    'brand.neutral': row.branding.neutral,
    'brand.greyColor': row.branding.greyColor,
    'brand.glass': row.branding.glass,
    'brand.card': row.branding.card,
    'brand.fieldStyle': row.branding.fieldStyle,
    'brand.buttonDepth': row.branding.buttonDepth,
    'brand.topBarDepth': row.branding.topBarDepth,
    'brand.topBarFlatAtRest': row.branding.topBarFlatAtRest,
    'brand.actionsTint': row.branding.actionsTint,
    'brand.shape': row.branding.shape,
    'brand.font': row.branding.font,
    'brand.background': row.branding.background,
    'brand.logo': row.branding.logoPath,
    'brand.logoDark': row.branding.logoDarkPath,
    'brand.wordmark': row.branding.wordmarkPath,
    'brand.wordmarkDark': row.branding.wordmarkDarkPath,
    'brand.icon': row.branding.iconPath,
    'brand.appName': row.branding.appName,
    'brand.productPhotos': row.branding.productPhotos,
    'invoices.numbering': settings.numbering,
    'invoices.firstNumber': settings.next_invoice_number ?? undefined,
    'invoices.waitMinutes': settings.invoice_wait_minutes,
    'invoices.pacaNotice': settings.invoice_options.pacaNotice ?? '',
    'invoices.correctionMethod': settings.correction_method,
    'orders.nextNumber': settings.next_order_number,
    'reasons.cancel': settings.reasons.cancel,
    'reasons.cancelOtherWords': settings.reasons.cancelOtherWords,
    'reasons.correction': settings.reasons.correction,
    'reasons.correctionOtherWords': settings.reasons.correctionOtherWords,
    'deliveries.weekdays': row.delivery_weekdays,
    'deliveries.times': row.delivery_times,
    'deliveries.cutoff': row.order_cutoff?.slice(0, 5),
    'printers.automatic': settings.print_automatically,
    'signing.clientSigns': row.client_signing,
    'signing.arrival': row.signing.arrival,
    'signing.reasons': row.signing.reasons,
    'signing.checkItems': row.signing.checkItems,
    'signing.problemTypes': row.signing.problemTypes,
    'history.clientSeesChanges': row.client_sees_changes,
    'notices.everyoneAtLocation': row.client_notify_everyone,
    'notices.tellSigner': row.tell_signer,
    'drivers.mayInvoice': settings.drivers_may_invoice,
    ...paymentValuesOf(settings.payments),
    'accountant.email': settings.accountant.email,
    ...channelValuesFrom(settings.notification_options.channels),
  }
}

const columns =
  'name, address, address_place, phone, email, time_zone, default_document_language, branding, delivery_weekdays, delivery_times, order_cutoff, client_signing, signing, client_sees_changes, client_notify_everyone, tell_signer, onboarded_at, ' +
  'business_settings (numbering, next_invoice_number, next_order_number, invoice_wait_minutes, invoice_options, correction_method, print_automatically, drivers_may_invoice, notification_options, reasons, payments, accountant)'

export function createSettingsStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): SettingsStore {
  /** The person's first business where they work in the office, as the screens open it. */
  async function business(): Promise<string> {
    const result = await asPerson.from('memberships').select('business_id').eq('user_id', userId).is('client_id', null).is('removed_at', null).order('created_at').limit(1)
    const [place] = rowsOf('the office', placeRows, result)
    if (!place) throw new RefusedError('not_allowed')
    return place.business_id
  }

  return {
    async editor() {
      await business()
      return 'admin'
    },
    async read() {
      const id = await business()
      const row = rowsOf('the settings', businessRow, await asPerson.from('businesses').select(columns).eq('id', id).single())
      // The office: the business's own people whose role opens the office's orders.
      const staff = await asPerson.from('memberships').select('id, roles!memberships_role_id_business_id_fkey (permissions)').eq('business_id', id).is('client_id', null).is('removed_at', null)
      const officeUsers = rowsOf('the office', staffRows, staff).filter((person) => person.roles.permissions.includes('office.open')).length
      // The business's answer for each customer notification: the allowances with no location, yes where none is kept.
      const kept = rowsOf('the allowances', allowanceRows, await asServer.from('notification_allowances').select('event, allowed').eq('business_id', id).is('location_id', null))
      const allowances = Object.fromEntries(chefEvents.map((event) => [event, kept.find((answer) => answer.event === event)?.allowed ?? true]))
      return { values: { ...valuesOf(row), 'notices.allowances': allowances }, facts: { officeUsers }, onboarded: row.onboarded_at !== null }
    },
    async may(permission) {
      const id = await business()
      const mine = await asPerson.from('memberships').select('id, roles!memberships_role_id_business_id_fkey (permissions)').eq('business_id', id).eq('user_id', userId).is('client_id', null).is('removed_at', null).limit(1)
      if (rowsOf('your role', staffRows, mine).some((person) => person.roles.permissions.includes(permission))) return true
      // Stellara, setting a business up.
      const owner = await asServer.from('platform_owners').select('user_id').eq('user_id', userId).limit(1)
      return rowsOf('the platform owners', z.array(z.object({ user_id: z.string() })), owner).length > 0
    },
    async keepBrandImage(kind, image) {
      const path = `${await business()}/${kind}-${crypto.randomUUID()}.${image.type}`
      const { error } = await asServer.storage.from('brand').upload(path, image.bytes, { contentType: image.type === 'png' ? 'image/png' : 'image/jpeg', upsert: false })
      if (error) throw new Error(`Keeping the image failed: ${error.message}`)
      return path
    },
    async save(values, before, onboarded) {
      const answer = await asServer.rpc('save_business_settings', { p_user: userId, p_via: via, p_business: await business(), p_values: values, p_before: before, p_onboarded: onboarded })
      savedBy('Saving the settings', answer)
    },
  }
}
