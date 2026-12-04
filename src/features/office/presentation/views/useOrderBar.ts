import { computed, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { howToReach } from '@core/contacts'
import { summarizeSentOrder } from '@core/ordering'

import type { BarTool } from '@/shared/BarTools.vue'
import { useFormat } from '@/shared/format'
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
    const number = invoice?.kind === 'ready' ? invoice.number : ''
    const reach = howToReach(item.placedBy, item.location)
    const keys = orderTools(item, { today: office.today.value, invoiceReady: invoice?.kind === 'ready', mayVoid: tools.voidLabel.value !== undefined, mayEdit: editing.value.allowed })
    return keys.map((key) => {
      switch (key) {
        case 'print':
          return tool(key, { icon: 'printer', label: t('office.invoice.printNumber', { number }) })
        case 'contact':
          return reach.phone
            ? tool(key, { icon: 'phone', label: t('office.contact.call'), href: `tel:${reach.phone.value}` })
            : tool(key, { icon: 'mail', label: t('office.contact.email'), href: `mailto:${reach.email?.value ?? ''}` })
        case 'day':
          return tool(key, { icon: 'calendar', label: t('office.day.change') })
        case 'unsigned':
          return tool(key, { icon: 'check', label: t('signing.deliveredUnsigned'), to: { name: 'office-deliver', params: { reference: item.reference }, query: view.value ? { view: view.value } : {} } })
        case 'void':
          return tool(key, { icon: 'close', label: tools.voidLabel.value ?? '' })
        case 'cancel':
          return tool(key, { icon: 'close', label: t('office.businessCancel.confirm') })
      }
    })
  })

  /** "Main kitchen · $698.66": what Cancel and Void act on. */
  const about = computed(() => (order.value ? `${order.value.location.name}${t('order.summary.separator')}${format.money(summarizeSentOrder(order.value).total)}` : undefined))

  return { barTools, about }
}
