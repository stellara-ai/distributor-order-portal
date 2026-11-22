import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { daysBetween, type IsoDate } from '@core/ordering'

import { useFormat } from '@/app/format'
import { useConnection } from '@/shared/connection'
import { useConfirmOrder, useOfficeOrdersQuery, useOfficeSessionQuery } from '../data/queries'
import { useConfirmNotice } from './confirmNotice'

/**
 * What every office order screen needs: the orders, today, labels for delivery
 * days, and Confirm with its in-progress and failed states. Call once per screen.
 */
export function useOffice() {
  const { t } = useI18n()
  const format = useFormat()
  const online = useConnection()
  const session = useOfficeSessionQuery()
  const orders = useOfficeOrdersQuery()
  const confirm = useConfirmOrder()
  const notice = useConfirmNotice()

  const today = computed(() => session.data.value?.today)
  const all = computed(() => orders.data.value ?? [])
  const loading = computed(() => session.isPending.value || orders.isPending.value)
  const failed = computed(() => session.isError.value || orders.isError.value)

  /** "Today", "Tomorrow", or the date. */
  function deliveryLabel(date: IsoDate, style: 'short' | 'long' = 'short'): string {
    if (today.value) {
      const days = daysBetween(today.value, date)
      if (days === 0) return t('office.today')
      if (days === 1) return t('office.tomorrow')
    }
    return format.day(date, style)
  }

  /** The order being confirmed right now. */
  const confirming = ref<string>()

  /**
   * Confirms one order; resolves to whether it worked. Confirming twice is harmless.
   * Either way a notice follows on every office screen: Confirmed with Undo, or Not
   * confirmed with Try again, so a failure on a row that is not open is never missed.
   */
  async function confirmOne(reference: string): Promise<boolean> {
    confirming.value = reference
    const order = all.value.find((item) => item.reference === reference)
    const about = order ? { reference, location: order.location.name, day: deliveryLabel(order.deliveryDate) } : undefined
    try {
      await confirm.mutateAsync(reference)
      if (about) notice.show({ ...about, kind: 'confirmed' })
      return true
    } catch {
      if (about) notice.show({ ...about, kind: 'failed' })
      return false
    } finally {
      confirming.value = undefined
    }
  }

  function retry() {
    session.refetch()
    orders.refetch()
  }

  return { session, orders, all, today, loading, failed, online, deliveryLabel, confirming, confirmOne, retry }
}
