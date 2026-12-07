import { computed, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { howToReach } from '@core/contacts'
import { summarizeSentOrder } from '@core/ordering'
import { signatureAhead } from '@core/signing'

import type { BarTool } from '@/shared/BarTools.vue'
import { useFormat } from '@/shared/format'
import type { OfficeOrder } from '../../model'
import type { LineEditing } from '../../model/lines'
import { orderToolPriority, orderTools, type OrderToolKey } from '../components/orderTools'
import type { useOffice } from './useOffice'
import type { useOrderTools } from './useOrderTools'

/**
 * The open order's tools for the phone's bottom toolbar (`orderTools`), with their words and icons:
 * View invoice as the bar's lead, every other tool in the Actions sheet. Those that lead somewhere
 * carry where, the rest are opened by the screen. Also the line its
 * Cancel and Void sheets lead with, so the person sees what they act on.
 */
export function useOrderBar(
  order: Ref<OfficeOrder | undefined>,
  context: { office: ReturnType<typeof useOffice>; tools: ReturnType<typeof useOrderTools>; editing: Ref<LineEditing>; view: Ref<string | undefined> },
) {
  const { t } = useI18n()
  const format = useFormat()
  const { office, tools, editing, view } = context

  const tool = (key: OrderToolKey, fields: Omit<BarTool, 'key' | 'priority' | 'final'>): BarTool => ({
    key,
    priority: orderToolPriority[key],
    final: key === 'void' || key === 'cancel',
    ...fields,
  })

  /**
   * View invoice, the bar's lead, always in its place so the bar keeps its shape: greyed until the
   * order has one, a spinner while it is made or read, then the invoice.
   */
  const lead = computed<BarTool>(() => {
    const invoice = tools.invoice.state.value
    const base = tool('invoice', { icon: 'receipt', word: t('barWords.invoice'), label: t('office.invoice.none') })
    if (invoice?.kind === 'ready') return { ...base, label: t('office.invoice.open', { number: invoice.number }), href: invoice.open }
    if (invoice?.kind === 'making' || invoice?.kind === 'loading') return { ...base, label: t('office.invoice.loading'), state: 'busy' }
    return { ...base, state: 'off' }
  })

  /**
   * The Actions sheet: the same tiles on every order, in the same places (owner, 2026-12-04): Print,
   * Sign, Delivered, Call, Email, Record payment, Credit memo, then Void invoice or Cancel order apart. One that does not apply to this
   * order is greyed, saying why when tapped.
   */
  const barTools = computed<BarTool[]>(() => {
    const item = order.value
    if (!item) return []
    const invoice = tools.invoice.state.value
    const ready = invoice?.kind === 'ready' ? invoice : undefined
    const number = ready?.number ?? ''
    const kept = view.value ? { view: view.value } : {}
    const reach = howToReach(item.placedBy, item.location)
    const now = new Set(orderTools(item, { today: office.today.value, invoiceReady: ready !== undefined, mayVoid: tools.voidLabel.value !== undefined, mayEdit: editing.value.allowed, mayPay: office.may.value.pay }))

    /** Why a tool does not apply to this order now. */
    const why = (key: OrderToolKey): string => {
      if (key === 'call') return t('barWords.why.noPhone')
      if (key === 'email') return t('barWords.why.noEmail')
      if (key === 'pay') return !office.may.value.pay ? t('common.notAllowed') : item.payment ? t('barWords.why.paid') : t('office.invoice.none')
      if (key === 'credit') return !office.may.value.pay ? t('common.notAllowed') : !item.payment ? t('office.invoice.none') : t('barWords.why.notDelivered')
      if (item.status === 'canceled') return t('barWords.why.canceled')
      if (item.status === 'delivered' && key !== 'print') return t('barWords.why.delivered')
      if (key === 'sign' && signatureAhead(item)) return t('barWords.why.signed')
      if (key !== 'cancel' && !ready) return t('office.invoice.none')
      return t('barWords.why.none')
    }
    const slot = (key: OrderToolKey, fields: Omit<BarTool, 'key' | 'priority' | 'final'>): BarTool => (now.has(key) ? tool(key, fields) : { ...tool(key, fields), state: 'off', why: why(key) })
    const deliver = { name: 'office-deliver', params: { reference: item.reference }, query: kept }
    // Void once invoiced, Cancel before: one place, as they never both apply.
    const ending = now.has('void') || (!now.has('cancel') && item.invoiced) ? 'void' : 'cancel'

    return [
      slot('print', { icon: 'printer', word: t('barWords.print'), label: number ? t('office.invoice.printNumber', { number }) : t('office.invoice.print') }),
      slot('sign', { icon: 'signature', word: t('barWords.sign'), label: t('signing.sign'), to: { name: 'office-sign', params: { reference: item.reference }, query: kept } }),
      // Delivered with no signature on screen: under the one given before, or as signed on paper. One word in every case (owner, 2026-12-06).
      slot('unsigned', { icon: 'truck', word: t('barWords.deliver'), label: t('signing.markDelivered'), to: deliver }),
      // Whoever sent it, on any order, while there is a way to reach them (owner, 2026-12-04).
      slot('call', { icon: 'phone', word: t('barWords.call'), label: t('office.contact.call'), ...(reach.phone ? { href: `tel:${reach.phone.value}` } : {}) }),
      slot('email', { icon: 'mail', word: t('barWords.email'), label: t('office.contact.email'), ...(reach.email ? { href: `mailto:${reach.email.value}` } : {}) }),
      slot('pay', { icon: 'cash', word: t('barWords.pay'), label: t('office.payment.record') }),
      slot('credit', { icon: 'receipt-refund', word: t('barWords.credit'), label: t('office.credit.start') }),
      ending === 'void'
        ? slot('void', { icon: 'circle-x', word: t('barWords.void'), label: tools.voidLabel.value ?? t('office.correction.startVoid') })
        : slot('cancel', { icon: 'circle-x', word: t('barWords.cancel'), label: t('office.businessCancel.confirm') }),
    ]
  })

  /** "Main kitchen · $698.66": what Cancel and Void act on. */
  const about = computed(() => (order.value ? `${order.value.location.name}${t('order.summary.separator')}${format.money(summarizeSentOrder(order.value).total)}` : undefined))

  return { lead, barTools, about }
}
