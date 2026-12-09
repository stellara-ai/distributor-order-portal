import './assets/main.css'
import 'virtual:looks.css'

import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import { createApp } from 'vue'

import App from './App.vue'
import { brandBeforeFirstFrame } from './app/brandAtStart'
import { parseAppEnv } from './app/env'
import { trackErrors } from './app/errorTracking'
import { linkInstallDetails } from './app/installDetails'
import { routeLaunches } from './app/launches'
import { i18n } from './shared/i18n'
import { createAccount } from './app/account'
import { keepAccountLanguage } from './app/accountLanguage'
import { demo, router } from './app/router'
import { markScrolling } from './app/scrollbars'
import { guard } from './app/session'
import { accountKey } from './shared/account'
import { notificationBellKey } from './shared/notificationBell'
import { notificationChoicesKey, smsWelcomeKey } from './shared/notificationChoices'
import { createSupabaseDriving, drivingSourceKey } from './features/driving'
import { createSupabaseOffice, officeSourceKey } from './features/office'
import { createSupabaseOrdering, orderingSourceKey } from './features/ordering'
import { createSupabaseNotifications, forgetThisDevice, NotificationBell, resumeAlerts, NotificationChoices, notificationsSourceKey, SmsWelcome, saveMyLanguage } from './features/notifications'
import { createSupabaseSession, sessionSourceKey } from './features/session'
import { createSupabaseSigning, signingSourceKey } from './features/signing'

// Stops here, naming the setting, if this copy of the app was built without one.
const env = parseAppEnv(import.meta.env)
// The business's own name and icon for installing the app; does not hold up the first screen.
void linkInstallDetails(env.supabaseUrl)

// The screens show their own connection state, so requests are not held back
// by the browser's guess at being online.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { networkMode: 'always', staleTime: 30_000 },
    mutations: { networkMode: 'always' },
  },
})

markScrolling(document)

const app = createApp(App).use(createPinia()).use(i18n)
// Uncaught errors go to Sentry, scrubbed, in a staging or production build given a DSN.
trackErrors(app, env, demo)
if (!demo) {
  const session = createSupabaseSession()
  app.provide(sessionSourceKey, session)
  app.provide(orderingSourceKey, createSupabaseOrdering())
  app.provide(officeSourceKey, createSupabaseOffice())
  app.provide(signingSourceKey, createSupabaseSigning())
  app.provide(drivingSourceKey, createSupabaseDriving())
  app.provide(accountKey, createAccount(router, session, forgetThisDevice, resumeAlerts))
  app.provide(notificationsSourceKey, createSupabaseNotifications())
  app.provide(notificationBellKey, NotificationBell)
  app.provide(notificationChoicesKey, NotificationChoices)
  app.provide(smsWelcomeKey, SmsWelcome)
  keepAccountLanguage(saveMyLanguage)
  // Before the router starts, so no screen opens unguarded.
  guard(router, session, () => queryClient.clear())
}
// The business's brand and font are on the page before the first screen draws (white label).
void brandBeforeFirstFrame(demo).finally(() => {
  app.use(router).use(VueQueryPlugin, { queryClient }).mount('#app')
  // A link clicked while the installed app is open opens in it, without a reload.
  routeLaunches(router)
})
