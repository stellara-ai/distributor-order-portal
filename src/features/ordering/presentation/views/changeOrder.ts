import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { removalReasonLabel } from '@/shared/removalReason'
import type { useOrder } from './useOrder'

type Order = ReturnType<typeof useOrder>

/** Why a product or request of the order being changed cannot be changed here: the office already did. */
export function useHeldNote(order: Order) {
  const { t } = useI18n()
  const notes = computed(() => {
    const past = order.changing.value
    if (!past) return new Map<string, string>()
    const held = [
      ...past.lines.map((line) => ({ id: line.productId, change: line.change, added: line.added })),
      ...past.requests.map((request) => ({ id: request.id, change: request.change, added: request.added })),
    ]
    return new Map(
      held.flatMap(({ id, change, added }): [string, string][] => {
        if (added) return [[id, t('order.changes.added')]]
        if (!change) return []
        return [[id, change.reason ? t('order.changes.removed', { reason: removalReasonLabel(t, change.reason) }) : t('order.changes.changed')]]
      }),
    )
  })
  return (id: string) => notes.value.get(id)
}
