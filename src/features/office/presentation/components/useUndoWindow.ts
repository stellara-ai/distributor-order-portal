import { computed, onScopeDispose, ref, type Ref, watch } from 'vue'

import { undoUntil } from '@core/orderStatus'

import type { OfficeOrder } from '../../model'

/** Whether the order's confirmation can still be taken back; turns false by itself when the time has passed. */
export function useUndoWindow(order: () => OfficeOrder): Readonly<Ref<boolean>> {
  const open = ref(false)
  const until = computed(() => undoUntil(order()))
  let timer: ReturnType<typeof setTimeout> | undefined

  watch(
    until,
    (end) => {
      clearTimeout(timer)
      const left = end === undefined ? 0 : Date.parse(end) - Date.now()
      open.value = left > 0
      if (left > 0) timer = setTimeout(() => (open.value = false), left)
    },
    { immediate: true },
  )
  onScopeDispose(() => clearTimeout(timer))
  return open
}
