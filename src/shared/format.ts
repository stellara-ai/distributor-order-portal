import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { type Cents, formatCents, type Thousandths } from '@core/money'
import type { ClockTime, TimeRange } from '@core/delivery'
import type { IsoDate } from '@core/ordering'

import type { AppLocale } from './i18n'

/** Businesses on the platform are in the United States: dollars, and US number style in both languages. */
export function intlLocale(locale: AppLocale): string {
  return `${locale}-US`
}

/** Numbers, money and dates written the way the screen's language writes them. */
export function useFormat() {
  const { locale } = useI18n()
  const tag = computed(() => intlLocale(locale.value as AppLocale))

  function money(amount: Cents): string {
    return formatCents(amount, tag.value)
  }

  function quantity(amount: Thousandths): string {
    return new Intl.NumberFormat(tag.value, { maximumFractionDigits: 3 }).format(amount / 1000)
  }

  // A calendar day is formatted at noon UTC so no time zone can move it to another day.
  function day(date: IsoDate, style: 'short' | 'long' = 'short'): string {
    return new Intl.DateTimeFormat(tag.value, {
      weekday: style,
      day: 'numeric',
      month: style === 'short' ? 'short' : 'long',
      timeZone: 'UTC',
    }).format(new Date(`${date}T12:00:00Z`))
  }

  function weekday(date: IsoDate): string {
    return new Intl.DateTimeFormat(tag.value, { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))
  }

  function dayOfMonth(date: IsoDate): string {
    return new Intl.DateTimeFormat(tag.value, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
      new Date(`${date}T12:00:00Z`),
    )
  }

  /** A month and year from YYYY-MM for a heading, such as "November 2026" or "Noviembre de 2026". */
  function month(yearMonth: string): string {
    const text = new Intl.DateTimeFormat(tag.value, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
      new Date(`${yearMonth}-15T12:00:00Z`),
    )
    // Spanish writes months in lower case; a heading still starts with a capital.
    return text.charAt(0).toLocaleUpperCase(tag.value) + text.slice(1)
  }

  function dateTime(timestamp: string): string {
    return new Intl.DateTimeFormat(tag.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(timestamp))
  }

  /** A moment this year, short: "Nov 19, 10:30 AM". */
  function shortDateTime(timestamp: string): string {
    return new Intl.DateTimeFormat(tag.value, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(timestamp))
  }

  /** A moment as two short parts, for a narrow column: "Nov 19" and "10:30 AM". */
  function dateAndTime(timestamp: string): { date: string; time: string } {
    const moment = new Date(timestamp)
    return {
      date: new Intl.DateTimeFormat(tag.value, { month: 'short', day: 'numeric' }).format(moment),
      time: new Intl.DateTimeFormat(tag.value, { hour: 'numeric', minute: '2-digit' }).format(moment),
    }
  }

  /** A time of day without a date: "9:30 AM". Formatted in UTC, so no time zone can move it. */
  function time(at: ClockTime): string {
    return new Intl.DateTimeFormat(tag.value, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(`2026-01-01T${at}:00Z`))
  }

  /** Two times of day: "6 AM – 12 PM", with minutes only when there are some. */
  function timeRange({ from, to }: TimeRange): string {
    const minute = from.endsWith(':00') && to.endsWith(':00') ? undefined : ('2-digit' as const)
    return new Intl.DateTimeFormat(tag.value, { hour: 'numeric', minute, timeZone: 'UTC' }).formatRange(
      new Date(`2026-01-01T${from}:00Z`),
      new Date(`2026-01-01T${to}:00Z`),
    )
  }

  return { time, timeRange, money, quantity, day, weekday, dayOfMonth, month, dateTime, shortDateTime, dateAndTime }
}
