import { useI18n } from 'vue-i18n'

import type { DeliveryPeriod, DeliveryTime } from '@core/delivery'

import { useFormat } from './format'
import { hoursText } from './hours'

/** How a delivery time reads, on the chef's screens and the office's. */
export function useDeliveryTime() {
  const { t } = useI18n()
  const format = useFormat()

  function periodLabel(period: DeliveryPeriod): string {
    if (period === 'morning') return t('deliveryTime.morning')
    if (period === 'afternoon') return t('deliveryTime.afternoon')
    return t('deliveryTime.evening')
  }

  /** "Morning" or "9:30 AM", where room is short. It follows the day, where Spanish would say "Mañana" for both tomorrow and morning. */
  function shortText(time: DeliveryTime): string {
    if (time.kind === 'exact') return format.time(time.at)
    return time.period === 'morning' ? t('deliveryTime.morningAfterDay') : periodLabel(time.period)
  }

  /** "Morning, 6–12" or "9:30 AM". */
  function fullText(time: DeliveryTime): string {
    if (time.kind === 'exact') return format.time(time.at)
    return t('deliveryTime.withHours', { period: periodLabel(time.period), hours: hoursText(time) })
  }

  return { periodLabel, shortText, fullText }
}
