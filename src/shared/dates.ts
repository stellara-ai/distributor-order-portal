import type { IsoDate } from '@core/ordering'

/**
 * One way to write a date everywhere, in words so it cannot be misread (05/06 is a
 * different day to different people) and put together here so every browser writes
 * it the same: "Nov 23" and "23 nov", with the year only when it is not this year.
 */

/** The names come from the browser; three letters and no full stop, as some browsers write "sept." */
function name(date: Date, tag: string, part: 'weekday' | 'month', timeZone?: string): string {
  return new Intl.DateTimeFormat(tag, { [part]: 'short', timeZone }).format(date).slice(0, 3)
}

function dayAndMonth(day: number, month: string, year: number, tag: string, thisYear: number): string {
  if (tag.startsWith('es')) return `${day} ${month}${year === thisYear ? '' : ` ${year}`}`
  return `${month} ${day}${year === thisYear ? '' : `, ${year}`}`
}

/** A delivery day, with its weekday: "Thu Nov 26", "jue 26 nov". */
export function deliveryDay(date: IsoDate, tag: string, thisYear: number): string {
  // Noon UTC, so no time zone can move it to another day.
  const at = new Date(`${date}T12:00:00Z`)
  const day = dayAndMonth(at.getUTCDate(), name(at, tag, 'month', 'UTC'), at.getUTCFullYear(), tag, thisYear)
  return `${name(at, tag, 'weekday', 'UTC')} ${day}`
}

/** The calendar day a moment falls on in a time zone, such as the business's. */
export function dayIn(moment: Date | string, timeZone: string): IsoDate {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(moment))
}

/** The day something happened, where the person is: "Nov 23", "23 nov". */
export function momentDay(at: Date, tag: string, thisYear: number): string {
  return dayAndMonth(at.getDate(), name(at, tag, 'month'), at.getFullYear(), tag, thisYear)
}

/** A time of day, "7:58 AM" or "7:58 a.m.", that never breaks before its last part. */
export function clock(at: Date, tag: string, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat(tag, { hour: 'numeric', minute: '2-digit', hour12: true, timeZone }).formatToParts(at)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value.replace(/\s/g, '') ?? ''
  return `${part('hour')}:${part('minute')} ${part('dayPeriod')}`
}
