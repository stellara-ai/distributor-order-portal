import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { type Cents, formatCents, type Thousandths } from '@core/money'
import type { ClockTime } from '@core/delivery'
import type { IsoDate } from '@core/ordering'

import { clock, deliveryDay, momentDay } from './dates'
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

  // The device's own year, as everything here is read where the person is.
  const thisYear = () => new Date().getFullYear()

  /** A delivery day: "Thu Nov 26". */
  function day(date: IsoDate): string {
    return deliveryDay(date, tag.value, thisYear())
  }

  /** A delivery day read aloud, where only a screen reader hears it: "Thursday, November 26". Noon UTC, so no time zone can move it. */
  function spokenDay(date: IsoDate): string {
    return new Intl.DateTimeFormat(tag.value, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))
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

  /** When something happened: "Nov 23, 7:58 AM". */
  function dateTime(timestamp: string): string {
    const { date, time: at } = dateAndTime(timestamp)
    return `${date}, ${at}`
  }

  /** The same as two short parts, for a narrow column: "Nov 23" and "7:58 AM". */
  function dateAndTime(timestamp: string): { date: string; time: string } {
    const moment = new Date(timestamp)
    return { date: momentDay(moment, tag.value, thisYear()), time: clock(moment, tag.value) }
  }

  /** A time of day without a date: "9:30 AM". Formatted in UTC, so no time zone can move it. */
  function time(at: ClockTime): string {
    return clock(new Date(`2026-01-01T${at}:00Z`), tag.value, 'UTC')
  }

  return { time, money, quantity, day, spokenDay, weekday, dayOfMonth, month, dateTime, dateAndTime }
}
