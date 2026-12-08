import type { PersonChannel } from '@core/notifications'
import type { Permission } from '@core/permissions'
import type { Editor, SectionId, SettingFacts, SettingKey, SettingValues } from '@core/settings'

/** The permission each section of Negocio asks; the server checks each change again. */
export const sectionNeeds: Partial<Record<SectionId, Permission>> = {
  business: 'settings.manage',
  brand: 'settings.manage',
  orders: 'settings.manage',
  invoices: 'settings.manage',
  payments: 'settings.manage',
  deliveries: 'settings.manage',
  signing: 'settings.manage',
  clientsSee: 'settings.manage',
  drivers: 'settings.manage',
  users: 'team.manage',
  roles: 'team.manage',
  clients: 'clients.manage',
  routes: 'routes.manage',
  products: 'products.manage',
  prices: 'prices.set',
  printers: 'printing.manage',
  notices: 'settings.manage',
  events: 'settings.manage',
}

/** The sections someone holding these permissions may open, in the order given. */
export const sectionsFor = <T extends SectionId>(sections: readonly T[], held: readonly Permission[]): T[] =>
  sections.filter((id) => {
    const needs = sectionNeeds[id]
    return needs !== undefined && held.includes(needs)
  })

/** A business's settings as the office reads them: what is set, what its lists hold, and who is reading. */
export interface OfficeSettings {
  editor: Editor
  values: SettingValues['business']
  facts: SettingFacts
  /** Setup was complete once. */
  onboarded: boolean
}

export interface SettingEdit {
  key: SettingKey
  value: unknown
}

/** What a business's website gave its brand, said on the screen: the site, what was set and what it did not have; and how to put back what was there before. */
export interface SiteOutcome {
  website: string
  set: string[]
  missing: string[]
  undo: SettingEdit[]
}

/** One of the business's own people: the office, or a driver. */
export interface Member {
  id: string
  name: string
  email: string
  phone?: string
  /** Their role, which says what they may do. */
  roleId: string
  /** The channels the office offers them; in-app is everyone's. */
  channels: PersonChannel[]
  /** The person reading. */
  you: boolean
}

export interface NewMember {
  name: string
  email: string
  phone: string
  /** Their role, which says what they may do. */
  roleId: string
  language: 'en' | 'es'
  channels: PersonChannel[]
}

export interface MemberChange {
  id: string
  name: string
  phone: string
  /** Their role; none when taking them out. */
  roleId?: string
  /** Kept as they are when taking them out. */
  channels?: PersonChannel[]
  remove: boolean
}

/** A printer as Settings shows it: with the address invoices are emailed to. */
export interface PrinterEntry {
  id: string
  name: string
  email: string
  isDefault: boolean
}

export interface PrinterEdit {
  id?: string
  name: string
  email: string
  isDefault: boolean
}
