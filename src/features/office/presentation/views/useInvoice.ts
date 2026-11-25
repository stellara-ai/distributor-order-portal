import { computed, onScopeDispose, type Ref, ref, watch } from 'vue'

import { canBeIssued } from '@core/invoicing'

import { useInvoiceQuery } from '../../data/queries'
import type { OfficeOrder } from '../../model'
import type { InvoiceState } from '../../model/invoice'
import { useUndoWindow } from '../components/useUndoWindow'

/**
 * The open order's invoice, read once it exists: when the time to undo passes, or the last
 * missing price is set. Undefined while the order has none. Call once per screen.
 */
export function useInvoice(order: Ref<OfficeOrder | undefined>) {
  const undoable = useUndoWindow(() => order.value)
  const issued = computed(() => (order.value && !undoable.value && canBeIssued(order.value) ? order.value : undefined))
  const query = useInvoiceQuery(issued)

  const url = ref<string>()
  watch(
    () => query.data.value?.pdf,
    (pdf) => {
      if (url.value) URL.revokeObjectURL(url.value)
      url.value = pdf && URL.createObjectURL(pdf)
    },
    { immediate: true, flush: 'sync' },
  )
  onScopeDispose(() => url.value && URL.revokeObjectURL(url.value))

  const state = computed<InvoiceState | undefined>(() => {
    if (!issued.value) return undefined
    if (query.data.value && url.value) return { kind: 'ready', number: query.data.value.number, url: url.value }
    return query.isError.value ? { kind: 'failed' } : { kind: 'loading' }
  })

  return { state, retry: () => void query.refetch() }
}
