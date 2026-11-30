import { computed, ref, type Ref, watch } from 'vue'

import { ConnectionError } from '@/shared/connectionError'
import { isNotAllowed } from '@/shared/notAllowed'
import { isStale, useAddLine, useEditLine, useOfficeCatalogQuery, useOfficeSessionQuery } from '../../data/queries'
import type { OfficeOrder } from '../../model'
import type { LineEditing, LineSaved } from '../../model/lines'

/** Changing the lines of the order on the screen: saving, and the client's catalog, read only once a product is asked for. */
export function useLineEditing(order: Ref<OfficeOrder | undefined>) {
  const session = useOfficeSessionQuery()
  const editLine = useEditLine()
  const addLine = useAddLine()

  const wanted = ref(false)
  // The next order asks for its own.
  watch(
    () => order.value?.reference,
    () => (wanted.value = false),
  )
  const catalog = useOfficeCatalogQuery(
    computed(() => order.value?.locationId ?? ''),
    computed(() => wanted.value && order.value !== undefined),
  )

  async function saved(change: () => Promise<unknown>): Promise<LineSaved> {
    try {
      await change()
      return 'saved'
    } catch (error) {
      // Its cause is logged where it is sent.
      if (isStale(error)) return 'stale'
      if (isNotAllowed(error)) return 'notAllowed'
      return error instanceof ConnectionError ? 'offline' : 'failed'
    }
  }

  return computed<LineEditing>(() => ({
    catalog: catalog.data.value,
    allowed: session.data.value?.permissions.includes('orders.edit') ?? false,
    catalogFailed: catalog.isError.value,
    saving: editLine.isPending.value || addLine.isPending.value,
    wantCatalog: () => (wanted.value = true),
    retryCatalog: () => void catalog.refetch(),
    edit: (revision, edit) => saved(() => editLine.mutateAsync({ reference: order.value?.reference ?? '', revision, edit })),
    add: (revision, line) => saved(() => addLine.mutateAsync({ reference: order.value?.reference ?? '', revision, line })),
  }))
}
