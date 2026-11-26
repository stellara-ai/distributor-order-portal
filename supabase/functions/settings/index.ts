/** The business's settings: read them, and change them through the one settings module. */
import { createSettingsStore } from '../_shared/adapters/settingsStore.ts'
import { type Action, serveUseCases } from '../_shared/server.ts'
import { changeSettings, readSettings } from '../_shared/use-cases/settings.ts'

const settings = (run: (store: ReturnType<typeof createSettingsStore>, input: unknown) => Promise<unknown>): Action => (caller, input) => run(createSettingsStore(caller), input)

serveUseCases('settings', {
  readSettings: settings((store) => readSettings(store)),
  changeSettings: settings(changeSettings),
})
