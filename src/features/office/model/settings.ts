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
