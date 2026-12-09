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
