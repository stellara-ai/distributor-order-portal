import * as z from 'zod'

import { RefusedError } from '@core/orderInput'

export interface OptIn {
  phone: string
  orders: boolean
  marketing: boolean
  language: 'en' | 'es'
}

const answer = z.object({ result: z.object({ recorded: z.array(z.enum(['orders', 'marketing'])) }) })
const refusals = { 400: 'invalid', 404: 'not_allowed', 429: 'too_many' } as const

/**
 * Keeps the boxes ticked on the public opt-in page, for the business whose address the page is on.
 * Needs no sign-in. Refuses `invalid` (a number that is not a US one), `not_allowed` (an address
 * that is no business's) and `too_many` (more than 10 answers today for this phone).
 */
export async function sendOptIn(host: string, said: OptIn): Promise<void> {
  const url = import.meta.env.VITE_SUPABASE_URL
  if (!url) throw new Error('The Supabase settings are missing.')
  const response = await fetch(`${url}/functions/v1/consent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ host, ...said }) })
  const refusal = refusals[response.status as keyof typeof refusals]
  if (refusal) throw new RefusedError(refusal)
  if (!response.ok) throw new Error(`Keeping the consent failed: ${response.status}`)
  answer.parse(await response.json())
}
