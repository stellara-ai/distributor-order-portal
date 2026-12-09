import type * as Sentry from '@sentry/vue'
import type { App } from 'vue'

import { scrubErrorText } from '@core/errorText'

import type { AppEnv } from './env'

type SentryEvent = Parameters<NonNullable<Sentry.BrowserOptions['beforeSend']>>[0]
type Crumb = Parameters<NonNullable<Sentry.BrowserOptions['beforeBreadcrumb']>>[0]

/** An error event with no email address or phone number left in its words, and no person. */
export function scrubEvent(event: SentryEvent): SentryEvent {
  for (const value of event.exception?.values ?? []) {
    if (value.value) value.value = scrubErrorText(value.value)
  }
  if (event.message) event.message = scrubErrorText(event.message)
  if (event.request?.url) event.request.url = scrubErrorText(event.request.url)
  delete event.user
  return event
}

/** A breadcrumb with the same words taken out; what a screen logs stays on the device. */
export function scrubCrumb(crumb: Crumb): Crumb | null {
  if (crumb.category === 'console') return null
  if (crumb.message) crumb.message = scrubErrorText(crumb.message)
  if (typeof crumb.data?.url === 'string') crumb.data.url = scrubErrorText(crumb.data.url)
  return crumb
}

/**
 * Sends the app's uncaught errors to Sentry, only from a build given a DSN and never from the demo.
 * Errors only: no tracing, no session replay, no component props, no person.
 */
export function trackErrors(app: App, env: AppEnv, demo: boolean): void {
  const dsn = env.sentryDsn
  if (!dsn || demo || env.environment === 'local') return
  // Loaded after the first screen, so it never adds to what a phone downloads before it.
  void import('@sentry/vue').then((Sentry) => Sentry.init({
    app,
    dsn,
    environment: env.environment,
    // Nothing about the person or what they sent: no user, cookies, headers, bodies or query strings.
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
    attachProps: false,
    initialScope: { tags: { side: 'browser', host: location.host } },
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubCrumb,
  }), (error: unknown) => console.warn(`Error tracking did not load: ${error instanceof Error ? error.message : 'unknown'}`))
}
