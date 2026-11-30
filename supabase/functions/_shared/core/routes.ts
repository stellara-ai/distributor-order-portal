/**
 * Routes: who drives which kitchens on a day (decided 2026-11-29). A route is a named list of
 * kitchens tied to one driver; a kitchen is on one route, the same every day. For one day, a
 * kitchen can go on another route, or a whole route to another driver. A kitchen on no route is
 * every driver's; a business with no routes at all works as before, everyone seeing everything.
 *
 * Pure, no I/O. The database answers the same questions (`private.route_for`, `driver_for`,
 * `public.my_stops`); the server and the demo ask these.
 */

export interface Route {
  id: string
  name: string
  /** Null while the route waits for a driver. */
  driverId: string | null
}

export interface Routing {
  routes: readonly Route[]
  /** Each kitchen's usual route, and its place along it. */
  stops: readonly { locationId: string; routeId: string; position: number }[]
  /** For a day, a whole route driven by someone else. */
  dayDrivers: readonly { routeId: string; day: string; driverId: string }[]
  /** For a day, one kitchen on another route. */
  dayStops: readonly { locationId: string; day: string; routeId: string }[]
}

export const noRouting: Routing = { routes: [], stops: [], dayDrivers: [], dayStops: [] }

/** A kitchen's route on a day: the day's move, else its usual route, else none. */
export function routeOn(locationId: string, day: string, routing: Routing): string | undefined {
  return routing.dayStops.find((stop) => stop.locationId === locationId && stop.day === day)?.routeId ?? routing.stops.find((stop) => stop.locationId === locationId)?.routeId
}

/** A route's driver on a day: the day's driver, else its own; none while it waits for one. */
export function driverOn(routeId: string, day: string, routing: Routing): string | undefined {
  return routing.dayDrivers.find((change) => change.routeId === routeId && change.day === day)?.driverId ?? routing.routes.find((route) => route.id === routeId)?.driverId ?? undefined
}

/** Who hears of an order for a kitchen on a day: its route's driver; every driver when it is on no route, or when the business has none. */
export function driversHearing(locationId: string, day: string, routing: Routing, allDrivers: readonly string[]): string[] {
  const route = routing.routes.length > 0 ? routeOn(locationId, day, routing) : undefined
  if (!route) return [...allDrivers]
  const driver = driverOn(route, day, routing)
  return driver ? [driver] : [...allDrivers]
}

/** What a person works on that day, as `my_stops` answers it. */
export interface MyStops {
  routed: boolean
  /** No routes yet, or someone in the office who drives none: every kitchen. */
  everything: boolean
  mine: string[]
  unrouted: string[]
}

export function myStops(me: { id: string; role: 'admin' | 'driver' }, day: string, routing: Routing, activeLocations: readonly string[]): MyStops {
  const routed = routing.routes.length > 0
  const mine = activeLocations.filter((location) => {
    const route = routeOn(location, day, routing)
    return route !== undefined && driverOn(route, day, routing) === me.id
  })
  const unrouted = activeLocations.filter((location) => routeOn(location, day, routing) === undefined)
  return { routed, everything: !routed || (me.role === 'admin' && mine.length === 0), mine, unrouted }
}

/** Whether a kitchen's orders are on a person's screens that day. */
export const onMyScreens = (locationId: string, stops: MyStops): boolean => stops.everything || stops.mine.includes(locationId) || stops.unrouted.includes(locationId)
