import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { daysBetween, type IsoDate } from '@core/ordering'

import { useFormat } from '@/shared/format'
import { useConnection } from '@/shared/connection'
import { isStale, useAnswerCancel, useConfirmOrder, useMoveDelivery, useOfficeOrdersQuery, useOfficeSessionQuery } from '../../data/queries'
import type { OfficeOrder } from '../../model'
import { useConfirmNotice } from '../components/confirmNotice'
import type { DayMove } from '../components/dayMove'

/**
 * What every office order screen needs: the orders, today, labels for delivery
 * days, and Confirm, the answer to a cancel request and a new delivery day, with
 * their in-progress and failed states. Call once per screen.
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
  function deliveryLabel(date: IsoDate): string {
    if (today.value) {
      const days = daysBetween(today.value, date)
      if (days === 0) return t('office.today')
      if (days === 1) return t('office.tomorrow')
    }
    return format.day(date)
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
    const label = order ? `${order.location.name}${t('order.summary.separator')}${deliveryLabel(order.deliveryDate)}` : ''
    try {
      await confirm.mutateAsync({ reference, revision: order?.revision ?? 0 })
      notice.show({ kind: 'confirmed', references: [reference], label })
      return true
    } catch (error) {
      notice.show({ kind: isStale(error) ? 'changed' : 'failed', references: [reference], label })
      return false
    } finally {
      confirming.value = undefined
    }
  }

  /** True while "Confirm all ready" works through its orders. */
  const confirmingMany = ref(false)

  /**
   * Confirms several orders in turn ("Confirm all ready"). One notice follows: Confirmed
   * with one Undo for them all, or, if any failed, Not confirmed with Try again for those.
   * Each is confirmed as it was listed; one the kitchen changed meanwhile stays in the list.
   */
  async function confirmMany(references: string[]): Promise<void> {
    confirmingMany.value = true
    const listed = references.map((reference) => ({
      reference,
      revision: all.value.find((order) => order.reference === reference)?.revision ?? 0,
    }))
    const failed: string[] = []
    const changed: string[] = []
    for (const order of listed) {
      try {
        await confirm.mutateAsync(order)
      } catch (error) {
        ;(isStale(error) ? changed : failed).push(order.reference)
      }
    }
    confirmingMany.value = false
    const kind = failed.length > 0 ? 'failed' : changed.length > 0 ? 'changed' : 'confirmed'
    const affected = { failed, changed, confirmed: references }[kind]
    notice.show({ kind, references: affected, label: t('office.notice.orders', affected.length) })
  }

  const answer = useAnswerCancel()

  /** Answers the kitchen's cancel request on the order as the office sees it. A failure is said beside the buttons. */
  async function answerCancel({ reference, revision }: OfficeOrder, cancel: boolean): Promise<void> {
    if (answer.isPending.value) return
    try {
      await answer.mutateAsync({ reference, revision, cancel })
    } catch {
      // Kept by the mutation for the screen; its cause is logged where it is sent.
    }
  }

  const move = useMoveDelivery()
  const moving = ref<string>()
  const moveFailed = ref<string>()
  const dayMove = computed<DayMove>(() => ({
    deliveryWeekdays: session.data.value?.deliveryWeekdays ?? [],
    saving: moving.value,
    failed: moveFailed.value,
    disabled: !online.value,
  }))

  /** Moves the order, as the office sees it, to another delivery day; resolves to whether it worked. A failure is said on the order. */
  async function moveDay({ reference, revision, location }: OfficeOrder, day: IsoDate): Promise<boolean> {
    if (moving.value) return false
    moving.value = reference
    moveFailed.value = undefined
    try {
      await move.mutateAsync({ reference, revision, day })
      notice.show({ kind: 'moved', references: [reference], label: `${location.name}${t('order.summary.separator')}${deliveryLabel(day)}` })
      return true
    } catch {
      // Its cause is logged where it is sent.
      moveFailed.value = reference
      return false
    } finally {
      moving.value = undefined
    }
  }

  function retry() {
    session.refetch()
    orders.refetch()
  }

  return { session, orders, all, today, loading, failed, online, deliveryLabel, confirming, confirmOne, confirmingMany, confirmMany, answerCancel, answering: answer.isPending, answerFailed: answer.isError, dayMove, moveDay, retry }
}
