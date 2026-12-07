/**
 * The business's printers and its own people (the office and drivers), changed from Settings or by
 * an AI agent ("add Marco as a driver"), each with their role. A client's people are added on their
 * client's page. The database checks again who is asking, that the role is one the business's own
 * people may hold, and that someone always keeps People and roles.
 */

import * as z from 'zod'

import { optionalPhone } from '../core/phone.ts'
import type { PersonChannel } from '../core/notifications.ts'
import { RefusedError } from '../core/orderInput.ts'
import { parsed } from './chefOrders.ts'

export interface Member {
  id: string
  name: string
  email: string
  phone?: string
  /** Their role, which says what they may do. */
  roleId: string
  /** The channels the office offers them; in-app is everyone's. */
  channels: PersonChannel[]
  /** The person asking. */
  you: boolean
}

export interface PrinterEntry {
  id: string
  name: string
  email: string
  isDefault: boolean
}

export interface TeamStore {
  members(): Promise<Member[]>
  /** The sign-in for this email, made if there is none. Gives its user id. */
  signInFor(email: string): Promise<string>
  addMember(member: { userId: string; roleId: string; name: string; email: string; phone: string; language: 'en' | 'es' }): Promise<string>
  /** A role only when not removing them. */
  changeMember(change: { id: string; roleId?: string; name: string; phone: string; remove: boolean }): Promise<void>
  printers(): Promise<PrinterEntry[]>
  savePrinter(printer: { id?: string; name: string; email: string; isDefault: boolean }): Promise<string>
  removePrinter(id: string): Promise<void>
}

const name = z.string().trim().min(1).max(80)
const roleId = z.uuid()
const phone = optionalPhone

export const listMembers = (store: TeamStore) => store.members()
export const listPrinters = (store: TeamStore) => store.printers()

const inviteInput = z.object({ name, email: z.email().max(254), phone, roleId, language: z.enum(['en', 'es']).default('es') })

/** Adds one of the business's people with their role, and a sign-in they can use straight away. Doing it again gives the same person. */
export async function inviteMember(store: TeamStore, input: unknown): Promise<{ id: string }> {
  const member = parsed(inviteInput, input)
  const email = member.email.toLowerCase()
  const userId = await store.signInFor(email)
  return { id: await store.addMember({ ...member, email, userId }) }
}

const memberChange = z
  .object({ id: z.uuid(), name, phone, roleId: roleId.optional(), remove: z.boolean().default(false) })
  .refine((change) => change.remove || change.roleId !== undefined)

/** Changes someone's name, phone or role, or takes them out. Someone always keeps People and roles. */
export async function changeMember(store: TeamStore, input: unknown): Promise<{ id: string }> {
  const change = parsed(memberChange, input)
  const known = (await store.members()).find((member) => member.id === change.id)
  if (!known) throw new RefusedError('not_allowed')
  await store.changeMember(change)
  return { id: change.id }
}

const printerInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1).max(40),
  email: z.string().trim().regex(/^[^@\s]+@[^@\s]+$/).max(254),
  isDefault: z.boolean().default(false),
})

/** Adds a printer or changes one; the first printer becomes the default. */
export async function savePrinter(store: TeamStore, input: unknown): Promise<{ id: string }> {
  const printer = parsed(printerInput, input)
  const existing = await store.printers()
  const isDefault = printer.isDefault || existing.filter((item) => item.id !== printer.id).length === 0
  return { id: await store.savePrinter({ ...printer, isDefault }) }
}

export async function removePrinter(store: TeamStore, input: unknown): Promise<{ id: string }> {
  const { id } = parsed(z.object({ id: z.uuid() }), input)
  await store.removePrinter(id)
  return { id }
}
