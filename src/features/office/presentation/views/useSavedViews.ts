import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { type OrderSearch, queryOf } from '@core/orderSearch'
import { RefusedError } from '@core/orderInput'
import { ConnectionError } from '@/shared/connectionError'
import { isNotAllowed } from '@/shared/notAllowed'
import { useRemoveView, useSavedViewsQuery, useSaveView } from '../../data/queries'
import type { SavedView } from '../../model/savedViews'

const sameSearch = (a: Record<string, string>, b: Record<string, string>) => {
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key])
}

/**
 * The office's saved views, after the four built in: each a search kept under a name. The one whose
 * search is the page's, under All, shows as chosen; opening one puts its search in the address.
 * Saving and taking one away, with what went wrong said in words beside the sheet's buttons.
 */
export function useSavedViews(search: () => OrderSearch) {
  const route = useRoute()
  const router = useRouter()
  const { t } = useI18n()

  const read = useSavedViewsQuery()
  const views = computed<SavedView[]>(() => read.data.value ?? [])
  const chosen = computed(() => (route.query.view === 'all' ? views.value.find((view) => sameSearch(view.search, queryOf(search()))) : undefined))

  function open(id: string) {
    const view = views.value.find((item) => item.id === id)
    if (!view) return
    const order = typeof route.query.order === 'string' ? { order: route.query.order } : {}
    void router.replace({ query: { ...order, view: 'all', ...view.search } })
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

  /** Keeps the page's search under a name (a new view), or changes one of the person's own. */
  function save(change: { id?: string; name: string; shared: boolean }, done: () => void) {
    error.value = undefined
    const kept = change.id ? views.value.find((view) => view.id === change.id) : undefined
    const view = { id: change.id ?? crypto.randomUUID(), name: change.name, shared: change.shared, search: kept?.search ?? queryOf(search()) }
    saving.mutate(view, { onSuccess: done, onError: failed })
  }
  function remove(id: string, done: () => void) {
    error.value = undefined
    removing.mutate(id, { onSuccess: done, onError: failed })
  }

  const busy = computed(() => saving.isPending.value || removing.isPending.value)
  return { views, chosen, open, save, remove, busy, error, clearError: () => (error.value = undefined) }
}
