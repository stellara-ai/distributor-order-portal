/**
 * The business's routes in Supabase: read with the office person's own rights, changed with the
 * server's key for that person, whose place in the office the database checks again.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { RefusedError } from '../core/orderInput.ts'
import type { RouteStore } from '../use-cases/routes.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const placeRows = z.array(z.object({ business_id: z.string() }))
const routeRows = z.array(z.object({ id: z.string(), name: z.string(), driver_id: z.string().nullable() }))
const stopRows = z.array(z.object({ location_id: z.string(), route_id: z.string(), position: z.number() }))
const dayDriverRows = z.array(z.object({ route_id: z.string(), day: z.string(), driver_id: z.string() }))
const dayStopRows = z.array(z.object({ location_id: z.string(), day: z.string(), route_id: z.string() }))
const personRows = z.array(z.object({ id: z.string(), name: z.string(), roles: z.object({ permissions: z.array(z.string()) }) }))
const locationRows = z.array(z.object({ id: z.string(), name: z.string(), clients: z.object({ name: z.string() }).nullable() }))

/** Changes from yesterday on: a day still running somewhere stays listed. */
const sinceYesterday = () => new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)

export function createRouteStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): RouteStore {
  async function business(): Promise<string> {
    const result = await asPerson.from('memberships').select('business_id').eq('user_id', userId).is('client_id', null).is('removed_at', null).order('created_at').limit(1)
    const [place] = rowsOf('the office', placeRows, result)
    if (!place) throw new RefusedError('not_allowed')
    return place.business_id
  }
  const who = async () => ({ p_user: userId, p_via: via, p_business: await business() })

  return {
    async book() {
      const id = await business()
      const since = sinceYesterday()
      const [routes, stops, dayDrivers, dayStops, people, locations] = await Promise.all([
        asPerson.from('routes').select('id, name, driver_id').eq('business_id', id).order('name'),
        asPerson.from('route_stops').select('location_id, route_id, position').eq('business_id', id).order('position'),
        asPerson.from('route_day_drivers').select('route_id, day, driver_id').eq('business_id', id).gte('day', since).order('day'),
        asPerson.from('route_day_stops').select('location_id, day, route_id').eq('business_id', id).gte('day', since).order('day'),
        // Each link to roles named: memberships reach roles directly and through their locations.
        asPerson.from('memberships').select('id, name, roles!memberships_role_id_business_id_fkey (permissions)').eq('business_id', id).is('client_id', null).is('removed_at', null).order('name'),
        asPerson.from('locations').select('id, name, clients (name)').eq('business_id', id).eq('active', true).order('name'),
      ])
      const stopsOf = rowsOf('the stops', stopRows, stops)
      return {
        routes: rowsOf('the routes', routeRows, routes).map((route) => ({
          id: route.id,
          name: route.name,
          driverId: route.driver_id,
          stops: stopsOf.filter((stop) => stop.route_id === route.id).map((stop) => stop.location_id),
        })),
        dayDrivers: rowsOf('the day’s drivers', dayDriverRows, dayDrivers).map((row) => ({ routeId: row.route_id, day: row.day, driverId: row.driver_id })),
        dayStops: rowsOf('the day’s stops', dayStopRows, dayStops).map((row) => ({ locationId: row.location_id, day: row.day, routeId: row.route_id })),
        // Whoever's role is assignable to routes: drivers first, then the office, who may also drive.
        drivers: rowsOf('who may drive', personRows, people)
          .filter((person) => person.roles.permissions.includes('routes.assignable'))
          .sort((one, other) => Number(one.roles.permissions.includes('office.open')) - Number(other.roles.permissions.includes('office.open')))
          .map(({ id: person, name }) => ({ id: person, name })),
        locations: rowsOf('the kitchens', locationRows, locations).map((row) => ({ id: row.id, name: row.name, clientName: row.clients?.name ?? '' })),
      }
    },
    async saveRoute(route) {
      const answer = await asServer.rpc('save_route', { ...(await who()), p_route: route.id ?? null, p_name: route.name, p_driver: route.driverId })
      // Another route has that name.
      if (answer.error?.code === '23505') throw new RefusedError('invalid', 'name_taken')
      return z.string().parse(savedBy('Saving the route', answer))
    },
    async removeRoute(id) {
      savedBy('Removing the route', await asServer.rpc('remove_route', { ...(await who()), p_route: id }))
    },
    async setRouteStops(id, locations) {
      savedBy('Saving the route’s stops', await asServer.rpc('set_route_stops', { ...(await who()), p_route: id, p_locations: locations }))
    },
    async setDayDriver(routeId, day, driverId) {
      savedBy('Saving the day’s driver', await asServer.rpc('set_day_driver', { ...(await who()), p_route: routeId, p_day: day, p_driver: driverId }))
    },
    async moveStopForDay(locationId, day, routeId) {
      savedBy('Moving the stop for the day', await asServer.rpc('move_stop_for_day', { ...(await who()), p_location: locationId, p_day: day, p_route: routeId }))
    },
  }
}
