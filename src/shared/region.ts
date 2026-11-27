import { computed, type ComputedRef, type Ref } from 'vue'

/**
 * The state of an area of a screen fed by one or more queries. `error` only while there is
 * nothing to show; a refresh that fails keeps what was shown (`stale`), so an error never
 * replaces data.
 */
export type RegionState = 'loading' | 'error' | 'stale' | 'loaded'

export interface Region {
  state: RegionState
  /** Fetching again while showing data. */
  refreshing: boolean
}

/** What a region needs to know of each query, as TanStack Query reports it. */
export interface QueryStatus {
  isPending: boolean
  isLoadingError: boolean
  isRefetchError: boolean
  isFetching: boolean
}

export function regionOf(queries: readonly QueryStatus[]): Region {
  const state: RegionState = queries.some((query) => query.isLoadingError)
    ? 'error'
    : queries.some((query) => query.isPending)
      ? 'loading'
      : queries.some((query) => query.isRefetchError)
        ? 'stale'
        : 'loaded'
  return { state, refreshing: (state === 'loaded' || state === 'stale') && queries.some((query) => query.isFetching) }
}

/** A query as `useQuery` returns it: its status fields are refs. */
interface QueryRefs {
  isPending: Ref<boolean>
  isLoadingError: Ref<boolean>
  isRefetchError: Ref<boolean>
  isFetching: Ref<boolean>
  refetch: () => unknown
}

/** The region over some queries, and Try again: fetches again the ones that failed. */
export function useRegion(...queries: QueryRefs[]): { region: ComputedRef<Region>; retry: () => void } {
  const region = computed(() =>
    regionOf(queries.map((query) => ({ isPending: query.isPending.value, isLoadingError: query.isLoadingError.value, isRefetchError: query.isRefetchError.value, isFetching: query.isFetching.value }))),
  )
  function retry() {
    for (const query of queries) if (query.isLoadingError.value || query.isRefetchError.value) void query.refetch()
  }
  return { region, retry }
}
