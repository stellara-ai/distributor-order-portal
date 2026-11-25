import { FunctionsHttpError } from '@supabase/supabase-js'
import { type Refusal, refusals, RefusedError } from '@core/orderInput'
import * as z from 'zod'

import { api } from './client'

const refused = z.object({ error: z.object({ code: z.enum(refusals) }) })

/** Runs one of a function's use cases as the signed-in person. A refusal comes back as a `RefusedError`. */
export async function callUseCase(name: string, action: string, input: unknown): Promise<unknown> {
  const { data, error } = await api().functions.invoke(name, { body: { action, input } })
  if (!error) return data
  if (error instanceof FunctionsHttpError) {
    const body = refused.safeParse(await (error.context as Response).json().catch(() => undefined))
    const code: Refusal | undefined = body.success ? body.data.error.code : undefined
    if (code) throw new RefusedError(code)
  }
  throw error
}
