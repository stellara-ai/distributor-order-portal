import type { SendRecord } from '../../model'

type Translate = (key: string, values?: Record<string, unknown>) => string

/** What became of one day's send, in a line: "Sent · order 1050", "Not sent: Ana said no". */
export function sendLine(t: Translate, send: SendRecord): string {
  const by = send.answeredBy ?? ''
  if (send.status === 'sent') return t('favorites.auto.sent', { reference: send.reference ?? '' })
  if (send.status === 'held') return t('favorites.auto.held')
  if (send.status === 'heads_up') return t('favorites.auto.headsUp')
  switch (send.reason) {
    case 'answered_no':
      return t('favorites.auto.answeredNo', { by })
    case 'stopped':
      return t('favorites.auto.stopped', { by })
    case 'no_answer':
      return t('favorites.auto.noAnswer')
    case 'not_today':
      return t('favorites.auto.notToday')
    case 'turned_off':
      return t('favorites.auto.turnedOff')
    case 'no_delivery_day':
      return t('favorites.auto.noDeliveryDay')
    case 'cutoff_passed':
      return t('favorites.auto.cutoffPassed')
    default:
      return t('favorites.auto.notSent')
  }
}

/** The question a held send asks, by why it held. */
export function heldQuestion(t: Translate, send: SendRecord, values: { name: string; date: string }): string {
  if (send.reason === 'product_gone') return t('favorites.auto.heldGone', values)
  if (send.reason === 'cannot_order') return t('favorites.auto.heldPerson', { ...values, by: send.setBy })
  return t('favorites.auto.heldOrdered', { ...values, reference: send.existing ?? '' })
}

/** One day's send as a step of a history: a title, the line under it, and its mark (icon and tone). */
export interface SendEvent {
  title: string
  detail?: string
  icon: 'check' | 'chat' | 'clock' | 'person' | 'calendar' | 'settings' | 'circle-x'
  tone: 'ok' | 'new' | 'waiting' | 'by-office' | 'quiet' | 'problem'
}

/** What became of one day's send, split for a history: "Not sent" over "Ana said no.", with its mark. */
export function sendEvent(t: Translate, send: SendRecord): SendEvent {
  const by = send.answeredBy ?? ''
  if (send.status === 'sent') return { title: t('favorites.dialog.event.sent'), ...(send.reference ? { detail: t('favorites.dialog.event.order', { reference: send.reference }) } : {}), icon: 'check', tone: 'ok' }
  if (send.status === 'held') return { title: t('favorites.auto.held'), icon: 'chat', tone: 'new' }
  if (send.status === 'heads_up') return { title: t('favorites.auto.headsUp'), icon: 'clock', tone: 'new' }
  const title = t('favorites.auto.notSent')
  switch (send.reason) {
    case 'answered_no':
      return { title, detail: t('favorites.dialog.event.answeredNo', { by }), icon: 'person', tone: 'by-office' }
    case 'stopped':
      return { title, detail: t('favorites.dialog.event.stopped', { by }), icon: 'person', tone: 'by-office' }
    case 'no_answer':
      return { title, detail: t('favorites.dialog.event.noAnswer'), icon: 'clock', tone: 'waiting' }
    case 'cutoff_passed':
      return { title, detail: t('favorites.dialog.event.cutoffPassed'), icon: 'clock', tone: 'waiting' }
    case 'not_today':
      return { title, detail: t('favorites.dialog.event.notToday'), icon: 'calendar', tone: 'quiet' }
    case 'turned_off':
      return { title, detail: t('favorites.dialog.event.turnedOff'), icon: 'settings', tone: 'quiet' }
    case 'no_delivery_day':
      return { title, detail: t('favorites.dialog.event.noDeliveryDay'), icon: 'calendar', tone: 'waiting' }
    default:
      return { title, icon: 'circle-x', tone: 'problem' }
  }
}
