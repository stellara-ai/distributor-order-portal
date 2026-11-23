import type { IsoDate } from '@core/ordering'

/** A month written YYYY-MM. */
export type YearMonth = string

export function shiftDay(day: IsoDate, days: number): IsoDate {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function shiftMonth(month: YearMonth, months: number): YearMonth {
  const date = new Date(`${month}-01T00:00:00Z`)
  date.setUTCMonth(date.getUTCMonth() + months)
  return date.toISOString().slice(0, 7)
}

/** The month as whole weeks from Sunday; null where a cell is outside the month. */
export function monthWeeks(month: YearMonth): (IsoDate | null)[][] {
  const first: IsoDate = `${month}-01`
  const cells: (IsoDate | null)[] = Array.from({ length: new Date(`${first}T00:00:00Z`).getUTCDay() }, () => null)
  for (let day = first; day.startsWith(month); day = shiftDay(day, 1)) cells.push(day)
  while (cells.length % 7 > 0) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7))
}
