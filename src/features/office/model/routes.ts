/** The business's routes as the Rutas screens show them: each with its stops in order, the changes from today on, who may drive, and the kitchens. */
export interface RouteBook {
  routes: { id: string; name: string; driverId: string | null; stops: string[] }[]
  dayDrivers: { routeId: string; day: string; driverId: string }[]
  dayStops: { locationId: string; day: string; routeId: string }[]
  drivers: { id: string; name: string }[]
  locations: { id: string; name: string; clientName: string }[]
}

/** One change to the routes, as the office makes it. */
export type RouteChange =
  | { kind: 'save'; id?: string; name: string; driverId: string | null }
  | { kind: 'remove'; id: string }
  | { kind: 'stops'; id: string; locations: string[] }
  | { kind: 'dayDriver'; routeId: string; day: string; driverId: string | null }
  | { kind: 'dayStop'; locationId: string; day: string; routeId: string | null }
