import { StaleOrderError } from '@core/chefChanges'
import { RefusedError, type Refusal } from '@core/orderInput'

import { ConnectionError } from './connectionError'

/**
 * The one shape of a failed action, whatever threw it, so every screen says the same kind of thing
 * the same way. `offline`: no answer, so nothing is known (try again with signal). `refused`: the
 * server said no, with its reason. `stale`: someone changed it meanwhile (look again). `failed`:
 * anything else (try again).
 */
export type Problem = { kind: 'offline' } | { kind: 'refused'; refusal: Refusal; detail: string } | { kind: 'stale' } | { kind: 'failed' }

export function toProblem(error: unknown): Problem {
  if (error instanceof ConnectionError) return { kind: 'offline' }
  if (error instanceof StaleOrderError) return { kind: 'stale' }
  if (error instanceof RefusedError) return error.refusal === 'stale' ? { kind: 'stale' } : { kind: 'refused', refusal: error.refusal, detail: error.message }
  return { kind: 'failed' }
}
