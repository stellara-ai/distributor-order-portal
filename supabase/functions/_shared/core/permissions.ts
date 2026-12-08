/**
 * What a person may do, in one list (decided 2026-11-30): every action, read rule, screen and agent
 * tool asks `can(person, permission)`, and a business's roles are named sets of these. The database
 * holds the same list (`private.permission_ok`); a test keeps the two equal.
 *
 * Ordering permissions act within a client: the person holds them for the client and the locations
 * given on that client's page.
 */

export const permissionGroups = {
  office: ['office.open', 'orders.edit', 'orders.invoice', 'prices.set', 'products.manage', 'payments.manage'],
  business: ['settings.manage', 'team.manage', 'clients.manage', 'routes.manage', 'printing.manage'],
  delivery: ['drive.open', 'routes.assignable', 'loading.mark', 'deliveries.record'],
  ordering: ['order.open', 'orders.place', 'orders.change', 'deliveries.sign'],
} as const

export type PermissionGroup = keyof typeof permissionGroups
export type Permission = (typeof permissionGroups)[PermissionGroup][number]
export const permissions: readonly Permission[] = Object.values(permissionGroups).flat()

export const isPermission = (value: string): value is Permission => (permissions as readonly string[]).includes(value)

/**
 * The ready-made roles every business starts with, by their key; each is named in the reader's
 * language on screen. Administrador may open the delivery screens but drives no route (owner,
 * 2026-12-08): only a role assignable to routes does.
 */
export const readyRoles = {
  admin: [...permissionGroups.office, ...permissionGroups.business, 'drive.open', 'loading.mark', 'deliveries.record'],
  billing: ['office.open', 'orders.edit', 'orders.invoice', 'prices.set', 'payments.manage'],
  driver: ['drive.open', 'routes.assignable', 'loading.mark', 'deliveries.record', 'orders.invoice'],
  customer: ['order.open', 'orders.place', 'orders.change', 'deliveries.sign'],
  customer_view: ['order.open'],
} as const satisfies Record<string, readonly Permission[]>

export type ReadyRole = keyof typeof readyRoles

/**
 * Permissions that bring others with them: someone who may drive a route sees the delivery
 * screens, where their stops are. The database holds the same rule (`save_role`).
 */
export const brings: Partial<Record<Permission, readonly Permission[]>> = { 'routes.assignable': ['drive.open'] }

/** A role's permissions with what they bring. */
export const withBrought = (held: readonly Permission[]): Permission[] => [...new Set([...held, ...held.flatMap((permission) => brings[permission] ?? [])])]

/** The permission that keeps this one on, if any: it may not be turned off while that one is on. */
export const broughtBy = (held: readonly Permission[], permission: Permission): Permission | undefined =>
  held.find((other) => other !== permission && (brings[other] ?? []).includes(permission))

/** Ordering permissions need a client: someone holding them without one would have powers over nothing. */
export const needsClient = (held: readonly Permission[]): boolean => held.some((permission) => (permissionGroups.ordering as readonly string[]).includes(permission))

/**
 * Who a role is for (owner, 2026-12-06): the business's own team (office, delivery) or a client's
 * people (ordering). A role is one or the other, never both: a client's person never holds the
 * office's powers, and the team never holds a client's. A customer role always opens ordering.
 */
export const roleKinds = ['team', 'customer'] as const
export type RoleKind = (typeof roleKinds)[number]

/** The permission groups each kind of role chooses from. */
export const kindGroups = { team: ['office', 'business', 'delivery'], customer: ['ordering'] } as const satisfies Record<RoleKind, readonly PermissionGroup[]>

/** What a customer role always holds, so its people can open ordering at all. */
export const customerBase: readonly Permission[] = ['order.open']

/** A role's kind by what it holds: any ordering permission makes it a customer's. */
export const roleKindOf = (held: readonly string[]): RoleKind => (needsClient(held as Permission[]) ? 'customer' : 'team')

/** Whether a role is wholly one kind: no ordering permission at all, or ordering opened and nothing else. The database holds the same rule. */
export function isWholeRole(held: readonly string[]): boolean {
  if (roleKindOf(held) === 'team') return true
  return held.includes('order.open') && held.every((permission) => (permissionGroups.ordering as readonly string[]).includes(permission))
}

/**
 * Which permissions open each part of the app: any one of them does. The screens ask this to show
 * only what a person may do; every action and read is checked again on the server.
 */
export const opens = {
  /** The office's orders: the inbox, every order, one order. */
  orders: ['office.open'],
  /** Negocio, the business's settings: each section asks its own. */
  settings: ['settings.manage', 'team.manage', 'clients.manage', 'routes.manage', 'printing.manage', 'products.manage', 'prices.set'],
  /** The driver's screens. */
  drive: ['drive.open', 'loading.mark', 'deliveries.record'],
  /** A client's ordering screens. */
  ordering: ['order.open'],
} as const satisfies Record<string, readonly Permission[]>

export type AppPart = keyof typeof opens

/** Whether someone holding these permissions may open that part of the app. */
export const mayOpen = (held: readonly Permission[], part: AppPart): boolean => (opens[part] as readonly Permission[]).some((permission) => held.includes(permission))

/** Where someone starts: the office's orders, else the settings they keep, else the driver's screens, else ordering. */
export function startingPart(held: readonly Permission[]): AppPart | undefined {
  return (['orders', 'settings', 'drive', 'ordering'] as const).find((part) => mayOpen(held, part))
}

/**
 * Who a person is to the notifications and the business's lists: one of a client's people
 * (`client`), a driver (`driver`: their role may be put on a route, and does not open the office),
 * or else the office (`admin`). Said by the role, never guessed from the delivery screens (owner,
 * 2026-12-08). Someone in the office who may drive also hears as a driver (`mayDrive`).
 */
export function audienceOf(clientId: string | null, held: readonly string[]): 'admin' | 'driver' | 'client' {
  if (clientId !== null) return 'client'
  return held.includes('routes.assignable') && !held.includes('office.open') ? 'driver' : 'admin'
}

/** Whether someone may be put on a route as its driver, and so hears what drivers hear. */
export const mayDrive = (clientId: string | null, held: readonly string[]): boolean => clientId === null && held.includes('routes.assignable')
