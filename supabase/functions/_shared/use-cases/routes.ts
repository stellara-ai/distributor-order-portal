/**
 * The office's routes (decided 2026-11-29): make and name them, give each a driver, put kitchens
 * on them in their usual order, and for one day hand a route to another driver or a kitchen to
 * another route. From Negocio, Rutas, or by an AI agent ("put Banquet kitchen on North", "Luis
 * drives North on Friday", "which kitchens have no route"). The database checks again that the
 * office is asking.
 */

import * as z from 'zod'

import { parsed } from './chefOrders.ts'

/** Everything the Rutas screen shows: the routes with their stops in order, the changes from today on, who may drive, and the kitchens. */
export interface RouteBook {
  routes: { id: string; name: string; driverId: string | null; stops: string[] }[]
  dayDrivers: { routeId: string; day: string; driverId: string }[]
  dayStops: { locationId: string; day: string; routeId: string }[]
  drivers: { id: string; name: string }[]
  locations: { id: string; name: string; clientName: string }[]
}

export interface RouteStore {
  book(): Promise<RouteBook>
  /** Gives the route's id. Refuses a name another route has. */
  saveRoute(route: { id?: string; name: string; driverId: string | null }): Promise<string>
  removeRoute(id: string): Promise<void>
  setRouteStops(id: string, locations: string[]): Promise<void>
  setDayDriver(routeId: string, day: string, driverId: string | null): Promise<void>
  moveStopForDay(locationId: string, day: string, routeId: string | null): Promise<void>
}

const id = z.uuid()
const day = z.iso.date()
const routeInput = z.object({ id: id.optional(), name: z.string().trim().min(1).max(60), driverId: id.nullable() })
const removeInput = z.object({ id })
const stopsInput = z.object({ id, locations: z.array(id).max(500) })
const dayDriverInput = z.object({ routeId: id, day, driverId: id.nullable() })
const dayStopInput = z.object({ locationId: id, day, routeId: id.nullable() })

export const listRoutes = (store: RouteStore): Promise<RouteBook> => store.book()

/** A new route, or one renamed or given another driver. */
export async function saveRoute(store: RouteStore, raw: unknown): Promise<{ id: string }> {
  const route = parsed(routeInput, raw)
  return { id: await store.saveRoute({ ...(route.id ? { id: route.id } : {}), name: route.name, driverId: route.driverId }) }
}

/** Takes a route away; its kitchens are on no route until placed again. */
export async function removeRoute(store: RouteStore, raw: unknown): Promise<{ id: string }> {
  const { id: route } = parsed(removeInput, raw)
  await store.removeRoute(route)
  return { id: route }
}

/** The route's kitchens in their usual order: each once; one on another route moves here; one left out is on no route. */
export async function setRouteStops(store: RouteStore, raw: unknown): Promise<{ id: string; locations: string[] }> {
  const { id: route, locations } = parsed(stopsInput, raw)
  const once = [...new Set(locations)]
  await store.setRouteStops(route, once)
  return { id: route, locations: once }
}

/** For one day, someone else drives the route; no one named puts its own driver back. */
export async function setDayDriver(store: RouteStore, raw: unknown): Promise<{ routeId: string; day: string }> {
  const change = parsed(dayDriverInput, raw)
  await store.setDayDriver(change.routeId, change.day, change.driverId)
  return { routeId: change.routeId, day: change.day }
}

/** For one day, a kitchen goes on another route; no route named puts it back on its own. */
export async function moveStopForDay(store: RouteStore, raw: unknown): Promise<{ locationId: string; day: string }> {
  const change = parsed(dayStopInput, raw)
  await store.moveStopForDay(change.locationId, change.day, change.routeId)
  return { locationId: change.locationId, day: change.day }
}
