import { inWeekOrder } from '@core/favorites'
import type { Weekday } from '@core/ordering'

/** "Mon, Thu" in the reader's language, Monday first. */
export const sayDays = (days: readonly Weekday[], locale: string): string =>
  inWeekOrder(days)
    .map((day) => new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 10, 22 + day))))
    .join(', ')

/** "9:30 AM", "9:30", as the reader's clock says it. */
export const sayTime = (time: string, locale: string): string => {
  const [hours, minutes] = time.split(':').map(Number) as [number, number]
  return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 0, 1, hours, minutes)))
}
