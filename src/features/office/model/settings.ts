import type { Editor, SettingFacts, SettingKey, SettingValues } from '@core/settings'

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

/** Someone in the business's office, or a driver. */
export interface Member {
  id: string
  name: string
  email: string
  phone?: string
  role: 'admin' | 'driver'
  /** Their role, which says what they may do. */
  roleId: string
  /** The person reading. */
  you: boolean
}

export interface NewMember {
  name: string
  email: string
  phone: string
  role: 'admin' | 'driver'
  language: 'en' | 'es'
}

export interface MemberChange {
  id: string
  name: string
  phone: string
  role: 'admin' | 'driver'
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
