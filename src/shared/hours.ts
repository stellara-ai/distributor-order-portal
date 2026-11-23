import type { ClockTime, TimeRange } from '@core/delivery'

function hour(at: ClockTime): string {
  const [hours, minutes] = at.split(':').map(Number) as [number, number]
  const shown = String(hours % 12 || 12)
  return minutes === 0 ? shown : `${shown}:${String(minutes).padStart(2, '0')}`
}

/** The hours of a time of day, beside its name: "Afternoon, 11:30–5:30". The name already says a.m. or p.m. */
export function hoursText({ from, to }: TimeRange): string {
  return `${hour(from)}–${hour(to)}`
}
