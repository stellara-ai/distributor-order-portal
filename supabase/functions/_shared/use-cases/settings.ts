/**
 * Reading and changing a business's settings. Every change goes through the one settings module
 * (core/settings.ts): its value, who may make it, whether it applies, and whether it is about
 * money or numbering, which needs the person's confirmation first. The screen and an AI agent
 * ("invoices start at 1500") call the same two.
 */

import * as z from 'zod'

import { RefusedError } from '../core/orderInput.ts'
import { type Editor, planChange, sectionStates, type SettingFacts, type SettingKey, type SettingValues, setupProgress } from '../core/settings.ts'
import { parsed } from './chefOrders.ts'

export type BusinessValues = SettingValues['business']

export interface SettingsStore {
  /** Who is asking: the business's office, or Stellara. Refused for anyone else. */
  editor(): Promise<Editor>
  read(): Promise<{ values: BusinessValues; facts: SettingFacts; onboarded: boolean }>
  /** Writes the new values in one step, with what they were for the audit record; marks setup complete once. */
  save(values: BusinessValues, before: BusinessValues, onboarded: boolean): Promise<void>
}

export async function readSettings(store: SettingsStore): Promise<{ editor: Editor; values: BusinessValues; facts: SettingFacts; onboarded: boolean }> {
  const editor = await store.editor()
  return { editor, ...(await store.read()) }
}

const changeInput = z.object({
  changes: z.array(z.object({ key: z.string().min(1).max(60), value: z.unknown() })).min(1).max(40),
  /** The person saw what will change and said yes: needed for anything about money or numbering. */
  confirmed: z.boolean().default(false),
})

/**
 * Applies several changes together, each checked against the settings as the ones before it left
 * them. All or nothing. Refuses one about money or numbering not yet confirmed.
 */
export async function changeSettings(store: SettingsStore, input: unknown): Promise<{ saved: SettingKey[]; setupComplete: boolean }> {
  const { changes, confirmed } = parsed(changeInput, input)
  const editor = await store.editor()
  const { values, facts, onboarded } = await store.read()
  let current: SettingValues = { business: { ...values } }
  const after: BusinessValues = {}
  const before: BusinessValues = {}
  for (const change of changes) {
    const plan = planChange(current, { key: change.key as SettingKey, value: change.value }, editor)
    if (!plan.ok) throw new RefusedError(plan.refusal === 'not_allowed' ? 'not_allowed' : 'invalid', plan.refusal)
    if (plan.confirm && !confirmed) throw new RefusedError('needs_confirmation')
    if (!(plan.key in before)) before[plan.key] = plan.from
    after[plan.key] = plan.to
    current = { business: { ...current.business, [plan.key]: plan.to } }
  }
  const progress = setupProgress(sectionStates(current, facts))
  const setupComplete = progress.done === progress.total
  await store.save(after, before, setupComplete && !onboarded)
  return { saved: Object.keys(after) as SettingKey[], setupComplete }
}
