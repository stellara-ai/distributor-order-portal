import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { daysBetween, type IsoDate } from '@core/ordering'
import { undoUntil } from '@core/orderStatus'

import { useFormat } from '@/shared/format'
import { useConnection } from '@/shared/connection'
import { ConnectionError } from '@/shared/connectionError'
import { useRegion } from '@/shared/region'
import { isNotAllowed } from '@/shared/notAllowed'
import { isStale, isUndoExpired, useAnswerCancel, useCancelOrder, useConfirmOrder, useHandleLook, useMoveDelivery, useOfficeOrdersQuery, useOfficeSessionQuery, useUndoConfirm } from '../../data/queries'
import type { OfficeOrder, ReasonPick } from '../../model'
import type { Undoable } from '../../model/notice'
import { useNoticeStore } from '../../state/notice'
import type { DayMove } from '../components/dayMove'
import type { LookHandling } from '../components/lookHandling'
import { movedOn, tooSoon } from './pressGuard'

/**
 * What every office order screen needs: the orders, today, labels for delivery
 * days, and Confirm and its Undo, the answer to a cancel request and a new delivery day, with
 * their in-progress and failed states. Call once per screen.
 */
export function useOffice() {
  const { t } = useI18n()
  const format = useFormat()
  const online = useConnection()
  const session = useOfficeSessionQuery()
  const orders = useOfficeOrdersQuery()
  const confirm = useConfirmOrder()
  const notice = useNoticeStore()

  const today = computed(() => session.data.value?.today)
  /** What the person may do with orders; the server checks again. */
  const may = computed(() => {
    const held = session.data.value?.permissions ?? []
    return { invoice: held.includes('orders.invoice'), edit: held.includes('orders.edit'), pay: held.includes('payments.manage') }
  })
  const all = computed(() => orders.data.value ?? [])
  // The orders area: an error only while there is nothing to show; a failed refresh keeps the list.
  const { region, retry } = useRegion(session, orders)
  const loading = computed(() => region.value.state === 'loading')
  const failed = computed(() => region.value.state === 'error')

  /** "Today", "Tomorrow", or the date. */
  function deliveryLabel(date: IsoDate): string {
    if (today.value) {
      const days = daysBetween(today.value, date)
      if (days === 0) return t('office.today')
      if (days === 1) return t('office.tomorrow')
    }
    return format.day(date)
  }

  /** How a notice names one order: "Main kitchen · Tomorrow". The day never splits over two lines. */
  function orderLabel({ location, deliveryDate }: OfficeOrder): string {
    return `${location.name}${t('order.summary.separator')}${deliveryLabel(deliveryDate).replaceAll(' ', '\u00a0')}`
  }

  /** The order being confirmed right now. */
  const confirming = ref<string>()

  /**
   * Confirms one order; resolves to whether it worked. Confirming twice is harmless.
   * Either way a notice follows on every office screen: Confirmed with Undo, or Not
   * confirmed with Try again, so a failure on a row that is not open is never missed.
   */
  async function confirmOne(reference: string): Promise<boolean> {
    if (tooSoon()) return false
    confirming.value = reference
    const order = all.value.find((item) => item.reference === reference)
    const label = order ? orderLabel(order) : ''
    try {
      const confirmed = await confirm.mutateAsync({ reference, revision: order?.revision ?? 0 })
      notice.show({ kind: 'confirmed', references: [reference], label, until: undoUntil(confirmed) })
      movedOn()
      return true
    } catch (error) {
      notice.show({ kind: isNotAllowed(error) ? 'notAllowed' : isStale(error) ? 'changed' : 'failed', references: [reference], label })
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
    if (tooSoon()) return
    confirmingMany.value = true
    const listed = references.map((reference) => ({
      reference,
      revision: all.value.find((order) => order.reference === reference)?.revision ?? 0,
    }))
    const failed: string[] = []
    const changed: string[] = []
    const refused: string[] = []
    const ends: string[] = []
    for (const order of listed) {
      try {
        const end = undoUntil(await confirm.mutateAsync(order))
        if (end) ends.push(end)
      } catch (error) {
        ;(isNotAllowed(error) ? refused : isStale(error) ? changed : failed).push(order.reference)
      }
    }
    confirmingMany.value = false
    movedOn()
    const kind = refused.length > 0 ? 'notAllowed' : failed.length > 0 ? 'failed' : changed.length > 0 ? 'changed' : 'confirmed'
    const affected = { notAllowed: refused, failed, changed, confirmed: references }[kind]
    // One Undo for the batch: for as long as every order in it can still be taken back.
    const until = ends.length > 0 ? ends.reduce((earliest, end) => (Date.parse(end) < Date.parse(earliest) ? end : earliest)) : undefined
    notice.show({ kind, references: affected, label: t('office.notice.orders', affected.length), until })
  }

  const answer = useAnswerCancel()

  /** Answers the kitchen's cancel request on the order as the office sees it. A failure is said beside the buttons. */
  async function answerCancel({ reference, revision }: OfficeOrder, cancel: boolean): Promise<void> {
    if (answer.isPending.value || tooSoon()) return
    try {
      await answer.mutateAsync({ reference, revision, cancel })
      movedOn()
    } catch {
      // Kept by the mutation for the screen; its cause is logged where it is sent.
    }
  }

  const businessCancel = useCancelOrder()

  /** The business cancels a sent order itself, with the reason the customer is told. Resolves to whether it worked; a failure is said in the sheet. */
  async function cancelOrder({ reference, revision }: OfficeOrder, pick: ReasonPick): Promise<boolean> {
    if (businessCancel.isPending.value) return false
    try {
      await businessCancel.mutateAsync({ reference, revision, pick })
      movedOn()
      return true
    } catch {
      return false
    }
  }

  const undoConfirm = useUndoConfirm()

  /**
   * Takes confirmations back (one order's, or a batch's, in turn); resolves to whether it
   * worked. A notice follows either way. Safe to repeat, so a batch that half-fails can be undone again.
   */
  async function undo({ references, label }: Undoable): Promise<boolean> {
    if (undoConfirm.isPending.value) return false
    try {
      for (const reference of references) {
        await undoConfirm.mutateAsync({ reference, confirmedAt: all.value.find((order) => order.reference === reference)?.confirmedAt })
      }
      notice.show({ kind: 'undone', references, label })
      movedOn()
      return true
    } catch (error) {
      const kind = isNotAllowed(error) ? 'notAllowed' : isUndoExpired(error) ? 'undoExpired' : isStale(error) ? 'undoChanged' : error instanceof ConnectionError ? 'undoUnknown' : 'undoFailed'
      notice.show({ kind, references, label })
      return false
    }
  }

  const move = useMoveDelivery()
  const moving = ref<string>()
  const moveFailed = ref<string>()
  /** The move was refused: the person may not change orders. */
  const moveRefused = ref(false)
  const dayMove = computed<DayMove>(() => ({
    deliveryWeekdays: session.data.value?.deliveryWeekdays ?? [],
    saving: moving.value,
    failed: moveFailed.value,
    notAllowed: moveRefused.value,
    disabled: !online.value,
    allowed: may.value.edit,
  }))

  /** Moves the order, as the office sees it, to another delivery day; resolves to whether it worked. A failure is said on the order. */
  async function moveDay(order: OfficeOrder, day: IsoDate): Promise<boolean> {
    const { reference, revision } = order
    if (moving.value) return false
    moving.value = reference
    moveFailed.value = undefined
    moveRefused.value = false
    try {
      await move.mutateAsync({ reference, revision, day })
      notice.show({ kind: 'moved', references: [reference], label: orderLabel({ ...order, deliveryDate: day }) })
      movedOn()
      return true
    } catch (error) {
      // Its cause is logged where it is sent.
      moveFailed.value = reference
      moveRefused.value = isNotAllowed(error)
      return false
    } finally {
      moving.value = undefined
    }
  }

  const handle = useHandleLook()
  const handling = ref<string>()
  const handleFailed = ref<string>()
  const handleRefused = ref(false)
  const look = computed<LookHandling>(() => ({
    saving: handling.value,
    failed: handleFailed.value,
    notAllowed: handleRefused.value,
    disabled: !online.value,
    allowed: may.value.edit,
  }))

  /** Marks what the order needed looked at handled; a failure is said beside the button. */
  async function handleLook({ reference }: OfficeOrder): Promise<void> {
    if (handling.value) return
    handling.value = reference
    handleFailed.value = undefined
    handleRefused.value = false
    try {
      await handle.mutateAsync(reference)
    } catch (error) {
      // Its cause is logged where it is sent.
      handleFailed.value = reference
      handleRefused.value = isNotAllowed(error)
    } finally {
      handling.value = undefined
    }
  }

  return { session, may, orders, all, today, region, loading, failed, online, deliveryLabel, orderLabel, confirming, confirmOne, confirmingMany, confirmMany, answerCancel, answering: answer.isPending, cancelOrder, cancelling: businessCancel.isPending, cancelFailed: businessCancel.isError, answerFailed: answer.isError, answerRefused: computed(() => isNotAllowed(answer.error.value)), undo, undoing: undoConfirm.isPending, dayMove, moveDay, look, handleLook, retry }
}
