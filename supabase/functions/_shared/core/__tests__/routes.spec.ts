import { describe, expect, it } from 'vitest'

import { driverOn, driversHearing, myStops, noRouting, onMyScreens, routeOn, type Routing } from '../routes.ts'

const day = '2026-12-01'
const routing: Routing = {
  routes: [
    { id: 'north', name: 'North', driverId: 'marco' },
    { id: 'south', name: 'South', driverId: 'luis' },
    { id: 'east', name: 'East', driverId: null },
  ],
  stops: [
    { locationId: 'banquet', routeId: 'north', position: 0 },
    { locationId: 'cafe', routeId: 'north', position: 1 },
    { locationId: 'hospital', routeId: 'south', position: 0 },
    { locationId: 'school', routeId: 'east', position: 0 },
  ],
  dayDrivers: [{ routeId: 'south', day, driverId: 'marco' }],
  dayStops: [{ locationId: 'cafe', day, routeId: 'south' }],
}
const all = ['banquet', 'cafe', 'hospital', 'school', 'new']

describe('who drives what', () => {
  it('puts a kitchen on the day’s route first, else its own, else none', () => {
    expect(routeOn('cafe', day, routing)).toBe('south')
    expect(routeOn('cafe', '2026-12-02', routing)).toBe('north')
    expect(routeOn('new', day, routing)).toBeUndefined()
  })

  it('gives a route the day’s driver first, else its own', () => {
    expect(driverOn('south', day, routing)).toBe('marco')
    expect(driverOn('south', '2026-12-02', routing)).toBe('luis')
    expect(driverOn('east', day, routing)).toBeUndefined()
  })

  it('tells only the route’s driver, and every driver of a kitchen on no route or a route with no driver', () => {
    expect(driversHearing('banquet', day, routing, ['marco', 'luis'])).toEqual(['marco'])
    expect(driversHearing('new', day, routing, ['marco', 'luis'])).toEqual(['marco', 'luis'])
    expect(driversHearing('school', day, routing, ['marco', 'luis'])).toEqual(['marco', 'luis'])
  })

  it('tells every driver of everything while the business has no routes', () => {
    expect(driversHearing('banquet', day, noRouting, ['marco', 'luis'])).toEqual(['marco', 'luis'])
  })
})

describe('what a person works on', () => {
  it('is their routes on that day, with its changes, and the kitchens on no route', () => {
    const marco = myStops({ id: 'marco', role: 'driver' }, day, routing, all)
    expect(marco).toEqual({ routed: true, everything: false, mine: ['banquet', 'cafe', 'hospital'], unrouted: ['new'] })
    const luis = myStops({ id: 'luis', role: 'driver' }, day, routing, all)
    expect(luis.mine).toEqual([])
    expect(onMyScreens('new', luis)).toBe(true)
    expect(onMyScreens('banquet', luis)).toBe(false)
  })

  it('is everything while there are no routes, and for the office when it drives none', () => {
    expect(myStops({ id: 'luis', role: 'driver' }, day, noRouting, all).everything).toBe(true)
    expect(myStops({ id: 'ana', role: 'admin' }, day, routing, all).everything).toBe(true)
    expect(myStops({ id: 'marco', role: 'admin' }, day, routing, all).everything).toBe(false)
  })
})
