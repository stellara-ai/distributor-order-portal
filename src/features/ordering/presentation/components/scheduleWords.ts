import { inWeekOrder } from '@core/favorites'
import type { Weekday } from '@core/ordering'

const dayName = (day: Weekday, locale: string) => new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 10, 22 + day)))

/** "Mon, Thu" in the reader's language, Monday first; three days or more in a row as one span, "Mon–Fri". */
export const sayDays = (days: readonly Weekday[], locale: string): string => {
  const week = [1, 2, 3, 4, 5, 6, 0] as const
  const chosen = inWeekOrder(days)
  const runs: Weekday[][] = []
  for (const day of chosen) {
    const last = runs.at(-1)
    const previous = last?.at(-1)
    if (last && previous !== undefined && week.indexOf(day as (typeof week)[number]) === week.indexOf(previous as (typeof week)[number]) + 1) last.push(day)
    else runs.push([day])
  }
  return runs
    .flatMap((run) => (run.length >= 3 ? [`${dayName(run[0] as Weekday, locale)}–${dayName(run.at(-1) as Weekday, locale)}`] : run.map((day) => dayName(day, locale))))
    .join(', ')
}

/** "9:30 AM", "9:30", as the reader's clock says it. */
export const sayTime = (time: string, locale: string): string => {
  const [hours, minutes] = time.split(':').map(Number) as [number, number]
  return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 0, 1, hours, minutes)))
}
