import { lastWentOut } from '@core/favorites'
import type { IsoDate } from '@core/ordering'
import { useI18n } from 'vue-i18n'

import type { KeptFavorite } from '../../data/favorites'
import type { SendRecord } from '../../model'
import { sayTime } from '../components/scheduleWords'

/** What a favorite's order and its ••• sheet say about when it last went out. */
export interface WentOut {
  /** Today: a warning; earlier this week: information. */
  tone: 'warning' | 'info'
  /** Above the order filled from it. */
  banner: string
  /** In its ••• sheet. */
  short: string
}

/**
 * When a favorite last went out, in words (owner, 2026-12-12): today, always, as a warning; earlier
 * this week only for one without days, since one with days goes again by design. Nothing else.
 */
export function useWentOut() {
  const { t, locale } = useI18n()
  return (favorite: KeptFavorite, sends: readonly SendRecord[], timeZone: string | undefined, now: Date = new Date()): WentOut | undefined => {
    if (!timeZone) return undefined
    const sentDays = sends.filter((send) => send.favoriteId === favorite.id && send.status === 'sent').map((send) => send.day as IsoDate)
    const went = lastWentOut(favorite, sentDays, timeZone, now)
    if (!went) return undefined
    const time = sayTime(went.time, locale.value)
    if (went.daysAgo === 0) return { tone: 'warning', banner: t('favorites.went.today', { time }), short: t('favorites.went.todayShort', { time }) }
    if (favorite.days.length > 0) return undefined
    const day = new Intl.DateTimeFormat(locale.value, { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${went.day}T12:00:00Z`))
    return { tone: 'info', banner: t('favorites.went.week', { day, time }), short: t('favorites.went.weekShort', { day, time }) }
  }
}
