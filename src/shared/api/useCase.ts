import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import { type Refusal, refusals, RefusedError } from '@core/orderInput'
import * as z from 'zod'

import { OutOfDateError, outOfDate } from '../appRelease'
import { ConnectionError } from '../connectionError'
import { api } from './client'

const answered = z.object({ result: z.unknown() })
const refused = z.object({ error: z.object({ code: z.enum(refusals) }) })

/**
 * Runs one of a function's use cases as the signed-in person. A refusal comes back as a `RefusedError`,
 * no answer as a `ConnectionError`. Nothing is sent from a copy of the app the server no longer works with.
 */
export async function callUseCase(name: string, action: string, input: unknown): Promise<unknown> {
  if (outOfDate.value) throw new OutOfDateError()
  const { data, error } = await api().functions.invoke(name, { body: { action, input } })
  if (!error) return answered.parse(data).result
  if (error instanceof FunctionsFetchError) throw new ConnectionError()
  if (error instanceof FunctionsHttpError) {
    const body = refused.safeParse(await (error.context as Response).json().catch(() => undefined))
    const code: Refusal | undefined = body.success ? body.data.error.code : undefined
    if (code) throw new RefusedError(code)
  }
  throw error
}
