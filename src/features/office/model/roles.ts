import type { Permission, ReadyRole } from '@core/permissions'

/** One of the business's roles, with how many people hold it. */
export interface RoleEntry {
  id: string
  /** A ready-made role, named in the reader's language until renamed. */
  ready?: ReadyRole
  name?: string
  /** What it is for, in the business's words; a ready-made one has its own line until then. */
  description?: string
  permissions: Permission[]
  people: number
}

/** One change to roles, or to who holds one. */
export type RoleChange =
  | { kind: 'save'; id?: string; name?: string; description?: string; permissions: Permission[] }
  | { kind: 'remove'; id: string }
  | { kind: 'member'; memberId: string; roleId: string }
  | { kind: 'location'; memberId: string; locationId: string; roleId: string | null }
