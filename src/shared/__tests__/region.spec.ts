import { describe, expect, it } from 'vitest'

import { regionOf } from '../region'

const query = (status: Partial<{ isPending: boolean; isLoadingError: boolean; isRefetchError: boolean; isFetching: boolean }> = {}) => ({
  isPending: false,
  isLoadingError: false,
  isRefetchError: false,
  isFetching: false,
  ...status,
})

describe('an area of a screen fed by queries', () => {
  it('loads until every query has data, and fails only while there is nothing to show', () => {
    expect(regionOf([query({ isPending: true }), query()])).toEqual({ state: 'loading', refreshing: false })
    expect(regionOf([query({ isLoadingError: true }), query({ isPending: true })])).toEqual({ state: 'error', refreshing: false })
    expect(regionOf([query(), query()])).toEqual({ state: 'loaded', refreshing: false })
  })

  it('keeps its data when a refresh fails, and says when it is fetching again', () => {
    expect(regionOf([query({ isRefetchError: true }), query()])).toEqual({ state: 'stale', refreshing: false })
    expect(regionOf([query({ isFetching: true }), query()])).toEqual({ state: 'loaded', refreshing: true })
    expect(regionOf([query({ isPending: true, isFetching: true })])).toEqual({ state: 'loading', refreshing: false })
  })
})
