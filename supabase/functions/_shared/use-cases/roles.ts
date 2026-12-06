/**
 * The business's roles (decided 2026-11-30): see them with how many people hold each, make or
 * change one (its name and permissions), remove one no one holds, give a person a role, and give a
 * client's person another role at one of their locations. From Negocio, Roles, the people forms,
 * or by an AI agent ("make a role that only invoices", "Ana only views the banquet location"). The
 * database checks again that the person asking may manage people (or clients, for a client's people),
 * and that the business always keeps someone who may manage people and roles.
 */

import * as z from 'zod'

import { RefusedError } from '../core/orderInput.ts'
import { isPermission, isWholeRole, type Permission, type ReadyRole } from '../core/permissions.ts'
import { parsed } from './chefOrders.ts'

export interface RoleEntry {
  id: string
  /** A ready-made role, named on screen in the reader's language until renamed. */
  ready?: ReadyRole
  /** The business's own name for it, when it has one. */
  name?: string
  /** What it is for, in the business's words. */
  description?: string
  permissions: Permission[]
  /** How many people hold it, at their own or at a location. */
  people: number
}

export interface RoleStore {
  /** Only for someone who may open the office (`not_allowed` otherwise). */
  roles(): Promise<RoleEntry[]>
  /** Gives the role's id. Refuses a name another role has, or a change leaving no one who may manage people. No description clears it. Administrador keeps every permission. */
  saveRole(role: { id?: string; name?: string; description?: string; permissions: Permission[] }): Promise<string>
  /** Refuses a role someone holds, and a ready-made one. */
  removeRole(id: string): Promise<void>
  setMemberRole(memberId: string, roleId: string): Promise<void>
  setLocationRole(memberId: string, locationId: string, roleId: string | null): Promise<void>
}

const id = z.uuid()
const permission = z.string().refine(isPermission)
const roleInput = z.object({ id: id.optional(), name: z.string().trim().min(1).max(60).optional(), description: z.string().trim().max(200).optional(), permissions: z.array(permission).max(50) })

export const listRoles = (store: RoleStore): Promise<RoleEntry[]> => store.roles()

/**
 * A new role needs a name; a role changed keeps its name unless a new one is given, and takes the line
 * given (none clears it). A role mixing the team's permissions with a client's is refused
 * (`role_kind`), as is a change that would put someone's role on the wrong side; the database checks
 * both again.
 */
export async function saveRole(store: RoleStore, raw: unknown): Promise<{ id: string }> {
  const role = parsed(
    roleInput.refine((given) => given.id !== undefined || given.name !== undefined),
    raw,
  )
  const permissions = [...new Set(role.permissions)] as Permission[]
  if (!isWholeRole(permissions)) throw new RefusedError('role_kind')
  return { id: await store.saveRole({ ...(role.id ? { id: role.id } : {}), ...(role.name ? { name: role.name } : {}), ...(role.description ? { description: role.description } : {}), permissions }) }
}

export async function removeRole(store: RoleStore, raw: unknown): Promise<{ id: string }> {
  const { id: role } = parsed(z.object({ id }), raw)
  await store.removeRole(role)
  return { id: role }
}

export async function setMemberRole(store: RoleStore, raw: unknown): Promise<{ memberId: string }> {
  const { memberId, roleId } = parsed(z.object({ memberId: id, roleId: id }), raw)
  await store.setMemberRole(memberId, roleId)
  return { memberId }
}

/** Another role at one location; none puts the person's own role back there. */
export async function setLocationRole(store: RoleStore, raw: unknown): Promise<{ memberId: string }> {
  const { memberId, locationId, roleId } = parsed(z.object({ memberId: id, locationId: id, roleId: id.nullable() }), raw)
  await store.setLocationRole(memberId, locationId, roleId)
  return { memberId }
}
