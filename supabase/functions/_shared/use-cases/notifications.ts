/**
 * A person's own notifications: marking them read, and choosing which events reach them on which
 * channel. Called from the list and Preferences, or by an AI agent ("mark them all read", "stop
 * emailing me about new orders"). Reading the list needs no use case: row-level security shows
 * each person only their own.
 */

import * as z from 'zod'

import { type Allowance, type BusinessDefault, channels, type ChefPlace, type Choice, choicesFor, chefEvents, officeEvents, type Preference, type Role } from '../core/notifications.ts'
import { RefusedError } from '../core/orderInput.ts'
import { parsed } from './chefOrders.ts'

/** What decides a person's choices: who they are, where they order for, and what is set already. */
export interface ChoiceContext {
  membershipId: string
  role: Role
  places: ChefPlace[]
  allowances: Allowance[]
  defaults: BusinessDefault[]
  preferences: Preference[]
}

export interface NotificationStore {
  /** Marks the caller's own unread in-app notifications read: these, or all. Gives how many changed. */
  markRead(which: string[] | 'all'): Promise<number>
  /** The caller's own, in their business; none for someone who is no longer a member. */
  choiceContext(): Promise<ChoiceContext | undefined>
  /** Keeps the caller's own choice. */
  setChoice(choice: { event: Choice['event']; channel: Choice['channel']; enabled: boolean }): Promise<void>
}

const input = z.union([z.object({ ids: z.array(z.uuid()).min(1).max(200) }), z.object({ all: z.literal(true) })])

/** Safe to call again: one already read stays as it was. */
export async function markRead(store: NotificationStore, raw: unknown): Promise<{ marked: number }> {
  const asked = parsed(input, raw)
  return { marked: await store.markRead('ids' in asked ? asked.ids : 'all') }
}

/** Every switch the caller may see, and how each stands. */
export async function myChoices(store: NotificationStore): Promise<{ choices: Choice[] }> {
  const context = await store.choiceContext()
  if (!context) throw new RefusedError('not_allowed')
  return { choices: choicesFor(context, context.places, context.allowances, context.defaults, context.preferences) }
}

const choiceInput = z.object({ event: z.enum([...chefEvents, ...officeEvents]), channel: z.enum(channels), enabled: z.boolean() })

/** Turns one event on or off on one channel, for the caller only. Only a switch they are shown, and never a locked one. */
export async function setChoice(store: NotificationStore, raw: unknown): Promise<{ choices: Choice[] }> {
  const asked = parsed(choiceInput, raw)
  const { choices } = await myChoices(store)
  const shown = choices.find((choice) => choice.event === asked.event && choice.channel === asked.channel)
  if (!shown || shown.locked) throw new RefusedError('not_allowed')
  if (shown.on !== asked.enabled) await store.setChoice(asked)
  return myChoices(store)
}
