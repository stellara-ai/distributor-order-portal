/**
 * What a person may do, in one list (decided 2026-11-30): every action, read rule, screen and agent
 * tool asks `can(person, permission)`, and a business's roles are named sets of these. The database
 * holds the same list (`private.permission_ok`); a test keeps the two equal.
 *
 * Ordering permissions act within a client: the person holds them for the client and the locations
 * given on that client's page.
 */

export const permissionGroups = {
  office: ['office.open', 'orders.edit', 'orders.invoice', 'prices.set', 'products.manage'],
  business: ['settings.manage', 'team.manage', 'clients.manage', 'routes.manage', 'printing.manage'],
  delivery: ['drive.open', 'loading.mark', 'deliveries.record'],
  ordering: ['order.open', 'orders.place', 'orders.change', 'deliveries.sign'],
} as const

export type PermissionGroup = keyof typeof permissionGroups
export type Permission = (typeof permissionGroups)[PermissionGroup][number]
export const permissions: readonly Permission[] = Object.values(permissionGroups).flat()

export const isPermission = (value: string): value is Permission => (permissions as readonly string[]).includes(value)

/** The ready-made roles every business starts with, by their key; each is named in the reader's language on screen. */
export const readyRoles = {
  admin: [...permissionGroups.office, ...permissionGroups.business, ...permissionGroups.delivery],
  billing: ['office.open', 'orders.edit', 'orders.invoice', 'prices.set'],
  driver: ['drive.open', 'loading.mark', 'deliveries.record', 'orders.invoice'],
  customer: ['order.open', 'orders.place', 'orders.change', 'deliveries.sign'],
  customer_view: ['order.open'],
} as const satisfies Record<string, readonly Permission[]>

export type ReadyRole = keyof typeof readyRoles

/** Ordering permissions need a client: someone holding them without one would have powers over nothing. */
export const needsClient = (held: readonly Permission[]): boolean => held.some((permission) => (permissionGroups.ordering as readonly string[]).includes(permission))
