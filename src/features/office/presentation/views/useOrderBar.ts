import { computed, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { howToReach } from '@core/contacts'
import { summarizeSentOrder } from '@core/ordering'
import { signatureAhead } from '@core/signing'

import type { BarTool } from '@/shared/BarTools.vue'
import { useFormat } from '@/shared/format'
import { slotsTaken, toolbarSlots } from '@/shared/toolbarFit'
import type { OfficeOrder } from '../../model'
import type { LineEditing } from '../../model/lines'
import { orderToolPriority, orderTools, type OrderToolKey } from '../components/orderTools'
import type { useOffice } from './useOffice'
import type { useOrderTools } from './useOrderTools'

/**
 * The open order's tools for the phone's bottom toolbar (`orderTools`), with their words and icons:
 * those that lead somewhere carry where, the rest are opened by the screen. Also the line its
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

  const barTools = computed<BarTool[]>(() => {
    const item = order.value
    if (!item) return []
    const invoice = tools.invoice.state.value
    const ready = invoice?.kind === 'ready' ? invoice : undefined
    const number = ready?.number ?? ''
    const kept = view.value ? { view: view.value } : {}
    const reach = howToReach(item.placedBy, item.location)
    const keys = orderTools(item, { today: office.today.value, invoiceReady: ready !== undefined, mayVoid: tools.voidLabel.value !== undefined, mayEdit: editing.value.allowed })
    return keys.map((key) => {
      switch (key) {
        case 'invoice':
          return tool(key, { icon: 'receipt', word: t('barWords.invoice'), label: t('office.invoice.open', { number }), href: ready?.open ?? '' })
        case 'sign':
          return tool(key, { icon: 'signature', word: t('barWords.sign'), label: t('signing.sign'), to: { name: 'office-sign', params: { reference: item.reference }, query: kept } })
        case 'contact':
          return reach.phone
            ? tool(key, { icon: 'phone', word: t('barWords.call'), label: t('office.contact.call'), href: `tel:${reach.phone.value}` })
            : tool(key, { icon: 'mail', word: t('barWords.email'), label: t('office.contact.email'), href: `mailto:${reach.email?.value ?? ''}` })
        case 'print':
          return tool(key, { icon: 'printer', word: t('barWords.print'), label: t('office.invoice.printNumber', { number }) })
        case 'unsigned':
          // Signed already: it is only marked delivered, under that signature, in Sign's place.
          return signatureAhead(item)
            ? { ...tool(key, { icon: 'check', word: t('barWords.deliver'), label: t('signing.markDelivered'), to: { name: 'office-deliver', params: { reference: item.reference }, query: kept } }), priority: orderToolPriority.sign }
            : tool(key, { icon: 'check', word: t('barWords.unsigned'), label: t('signing.deliveredUnsigned'), to: { name: 'office-deliver', params: { reference: item.reference }, query: kept } })
        case 'void':
          return tool(key, { icon: 'circle-x', word: t('barWords.void'), label: tools.voidLabel.value ?? '' })
        case 'cancel':
          return tool(key, { icon: 'circle-x', word: t('barWords.cancel'), label: t('office.businessCancel.confirm') })
      }
    })
  })

  /**
   * The slots of tools still on their way: while its invoice loads, those it will have once the
   * invoice is ready (view, print, sign, Void), so the bar holds their places instead of jumping.
   */
  const waiting = computed(() => {
    const item = order.value
    const kind = tools.invoice.state.value?.kind
    if (!item || (kind !== 'loading' && kind !== 'making')) return 0
    const slots = (keys: OrderToolKey[]) => slotsTaken(keys.map((key) => ({ priority: orderToolPriority[key], final: key === 'void' || key === 'cancel' })), toolbarSlots)
    const expected = orderTools(item, { today: office.today.value, invoiceReady: true, mayVoid: office.may.value.invoice, mayEdit: editing.value.allowed })
    return Math.max(0, slots(expected) - slotsTaken(barTools.value, toolbarSlots))
  })

  /** "Main kitchen · $698.66": what Cancel and Void act on. */
  const about = computed(() => (order.value ? `${order.value.location.name}${t('order.summary.separator')}${format.money(summarizeSentOrder(order.value).total)}` : undefined))

  return { barTools, waiting, about }
}
