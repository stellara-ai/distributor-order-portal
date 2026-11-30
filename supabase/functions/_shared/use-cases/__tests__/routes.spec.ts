import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { moveStopForDay, removeRoute, type RouteStore, saveRoute, setDayDriver, setRouteStops } from '../routes.ts'

const a = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'
const b = '3f1d2c4e-1111-4c51-9b8b-1f0e8f8f2a11'
const c = '9a8b7c6d-2222-4c51-9b8b-1f0e8f8f2a12'

function store(overrides: Partial<RouteStore> = {}): RouteStore {
  return {
    book: vi.fn(async () => ({ routes: [], dayDrivers: [], dayStops: [], drivers: [], locations: [] })),
    saveRoute: vi.fn(async () => a),
    removeRoute: vi.fn(async () => undefined),
    setRouteStops: vi.fn(async () => undefined),
    setDayDriver: vi.fn(async () => undefined),
    moveStopForDay: vi.fn(async () => undefined),
    ...overrides,
  }
}

describe('the office’s routes', () => {
  it('makes a route with its name trimmed, and a driver or none', async () => {
    const routes = store()
    expect(await saveRoute(routes, { name: '  North  ', driverId: b })).toEqual({ id: a })
    expect(routes.saveRoute).toHaveBeenCalledWith({ name: 'North', driverId: b })
    await saveRoute(routes, { id: a, name: 'North', driverId: null })
    expect(routes.saveRoute).toHaveBeenLastCalledWith({ id: a, name: 'North', driverId: null })
  })

  it('keeps each kitchen once, in the order given', async () => {
    const routes = store()
    expect(await setRouteStops(routes, { id: a, locations: [b, c, b] })).toEqual({ id: a, locations: [b, c] })
    expect(routes.setRouteStops).toHaveBeenCalledWith(a, [b, c])
  })

  it('hands a route to someone else for a day, and a kitchen to another route, and takes either back', async () => {
    const routes = store()
    await setDayDriver(routes, { routeId: a, day: '2026-12-04', driverId: b })
    await setDayDriver(routes, { routeId: a, day: '2026-12-04', driverId: null })
    expect(routes.setDayDriver).toHaveBeenLastCalledWith(a, '2026-12-04', null)
    await moveStopForDay(routes, { locationId: c, day: '2026-12-04', routeId: a })
    expect(routes.moveStopForDay).toHaveBeenCalledWith(c, '2026-12-04', a)
  })

  it.each([
    ['an empty name', () => saveRoute(store(), { name: '   ', driverId: null })],
    ['a name too long', () => saveRoute(store(), { name: 'x'.repeat(61), driverId: null })],
    ['a bad id', () => removeRoute(store(), { id: 'north' })],
    ['a bad kitchen', () => setRouteStops(store(), { id: a, locations: ['banquet'] })],
    ['too many kitchens', () => setRouteStops(store(), { id: a, locations: Array.from({ length: 501 }, () => b) })],
    ['a bad day', () => setDayDriver(store(), { routeId: a, day: 'Friday', driverId: b })],
  ])('refuses %s before asking the database', async (_, call) => {
    await expect(call()).rejects.toBeInstanceOf(RefusedError)
  })

  it('passes on the database’s refusal, such as someone not in the office', async () => {
    const routes = store({ removeRoute: vi.fn(async () => Promise.reject(new RefusedError('not_allowed'))) })
    await expect(removeRoute(routes, { id: a })).rejects.toMatchObject({ refusal: 'not_allowed' })
  })
})
