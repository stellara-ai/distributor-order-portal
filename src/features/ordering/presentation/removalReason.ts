import type { RemovalReason } from '@core/orderChanges'

type Translate = (
  key: 'order.removalReasons.outOfStock' | 'order.removalReasons.substitution' | 'order.removalReasons.chefAsked' | 'order.removalReasons.other',
) => string

/** Why a line was removed, in the screen's language; the office and the chef read the same words. */
export function removalReasonLabel(t: Translate, reason: RemovalReason): string {
  if (reason === 'outOfStock') return t('order.removalReasons.outOfStock')
  if (reason === 'substitution') return t('order.removalReasons.substitution')
  if (reason === 'chefAsked') return t('order.removalReasons.chefAsked')
  return t('order.removalReasons.other')
}
