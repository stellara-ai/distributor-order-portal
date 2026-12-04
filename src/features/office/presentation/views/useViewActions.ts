import { computed, ref } from 'vue'

import type { SavedView } from '../../model/savedViews'
import type { useOrderFinder } from './useOrderFinder'
import type { useSavedViews } from './useSavedViews'

interface Opens {
  open(view?: SavedView): void
}
interface Closes {
  close(): void
}

/**
 * What the orders list offers about its views, the same on a phone and a desk: keep the search as
 * a view, change the person's own view open, or, once something is added to it, update it to the
 * search as it is now, in one tap.
 */
export function useViewActions(
  savedViews: ReturnType<typeof useSavedViews>,
  finder: ReturnType<typeof useOrderFinder>,
  sheet: () => Opens | null | undefined,
  menu: () => Closes | null | undefined,
) {
  const viewAction = computed(() => {
    const chosen = savedViews.chosen.value
    if (chosen) return chosen.mine ? 'edit' : undefined
    return finder.asking.value ? 'save' : undefined
  })
  function openViewSheet() {
    const chosen = savedViews.chosen.value
    savedViews.clearError()
    sheet()?.open(chosen?.mine ? chosen : undefined)
  }
  function editFromMenu(id: string) {
    const view = savedViews.views.value.find((item) => item.id === id)
    if (!view) return
    menu()?.close()
    savedViews.clearError()
    sheet()?.open(view)
  }

  /** The person's own view open, added to or changed: it may take the search as it is now. */
  const mayUpdate = computed(() => savedViews.chosen.value?.mine === true && finder.changed.value)
  const updating = ref(false)
  function update() {
    const chosen = savedViews.chosen.value
    if (!chosen?.mine || savedViews.busy.value) return
    savedViews.clearError()
    updating.value = true
    savedViews.save({ id: chosen.id, name: chosen.name, shared: chosen.shared, update: true }, () => (updating.value = false))
  }
  /** Why updating failed, said beside it; the sheet says its own. */
  const updateError = computed(() => (updating.value ? savedViews.error.value : undefined))

  return { viewAction, openViewSheet, editFromMenu, mayUpdate, update, updateError }
}
