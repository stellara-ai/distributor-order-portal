import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { type OrderSearch, queryOf } from '@core/orderSearch'
import { RefusedError } from '@core/orderInput'
import { addToBar, isBuiltInView, type BuiltInView, shownBar } from '@core/viewBar'
import { ConnectionError } from '@/shared/connectionError'
import { isNotAllowed } from '@/shared/notAllowed'
import { useRemoveView, useSavedViewsQuery, useSaveView, useSetViewBar, useViewBarQuery } from '../../data/queries'
import type { SavedView } from '../../model/savedViews'

const sameSearch = (a: Record<string, string>, b: Record<string, string>) => {
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key])
}

/**
 * The office's saved views, each a search kept under a name, and the person's bar: the views shown
 * on the row, in their order. The one whose search is the page's, under All, shows as chosen;
 * opening one puts its search in the address. A view the person saves goes on their bar while it
 * has room. Saving and taking one away, with what went wrong said in words beside the sheet's buttons.
 */
export function useSavedViews(search: () => OrderSearch) {
  const route = useRoute()
  const router = useRouter()
  const { t } = useI18n()

  const read = useSavedViewsQuery()
  const views = computed<SavedView[]>(() => read.data.value ?? [])
  const barRead = useViewBarQuery()
  const bar = computed(() => shownBar(barRead.data.value, views.value.map((view) => view.id)))
  const settingBar = useSetViewBar()
  const barError = ref<string>()
  function setBar(next: string[]) {
    barError.value = undefined
    settingBar.mutate(next, { onError: () => (barError.value = t('views.barFailed')) })
  }

  /**
   * The saved view open: the one the address names, whatever is added on top of it; else, under All,
   * one whose search is the page's (a link from before views were named, or a search just saved).
   */
  const chosen = computed(() => {
    if (route.query.view !== 'all') return undefined
    const named = typeof route.query.saved === 'string' ? route.query.saved : undefined
    return named ? views.value.find((view) => view.id === named) : views.value.find((view) => sameSearch(view.search, queryOf(search())))
  })

  /** Opens a view from the Views menu: a built-in one by the screen's own way of choosing, a saved one here. */
  function openKey(key: string, pick: (view: BuiltInView) => void) {
    if (isBuiltInView(key)) pick(key)
    else open(key)
  }

  /**
   * Shows another built-in view (or All). Leaving a saved view lets its search go, so coming back to
   * All is All, not that view again.
   */
  function show(view: string) {
    const query = chosen.value ? Object.fromEntries(Object.entries(route.query).filter(([key]) => key === 'order')) : route.query
    void router.replace({ query: { ...query, view } })
  }

  function open(id: string) {
    const view = views.value.find((item) => item.id === id)
    if (!view) return
    const order = typeof route.query.order === 'string' ? { order: route.query.order } : {}
    void router.replace({ query: { ...order, view: 'all', saved: view.id, ...view.search } })
  }

  const saving = useSaveView()
  const removing = useRemoveView()
  const error = ref<string>()
  function failed(failure: unknown) {
    const refusal = failure instanceof RefusedError ? failure.refusal : undefined
    error.value = isNotAllowed(failure)
      ? t('common.notAllowed')
      : refusal === 'in_use'
        ? t('views.nameTaken')
        : refusal === 'too_many'
          ? t('views.tooMany')
          : failure instanceof ConnectionError
            ? t('views.offline')
            : t('views.failed')
  }

  /**
   * Keeps the page's search under a name (a new view), or changes one of the person's own: its name
   * and sharing, or (`update`) its search to the page's, with what was added on top.
   */
  function save(change: { id?: string; name: string; shared: boolean; update?: boolean }, done: () => void) {
    error.value = undefined
    const kept = change.id ? views.value.find((view) => view.id === change.id) : undefined
    const view = { id: change.id ?? crypto.randomUUID(), name: change.name, shared: change.shared, search: (change.update ? undefined : kept?.search) ?? queryOf(search()) }
    saving.mutate(view, {
      onSuccess: () => {
        const placed = change.id ? undefined : addToBar(bar.value, view.id)
        if (placed) setBar(placed)
        done()
      },
      onError: failed,
    })
  }
  function remove(id: string, done: () => void) {
    error.value = undefined
    removing.mutate(id, { onSuccess: done, onError: failed })
  }

  const busy = computed(() => saving.isPending.value || removing.isPending.value)
  return { views, chosen, open, openKey, show, save, remove, busy, error, clearError: () => (error.value = undefined), bar, setBar, barError }
}
