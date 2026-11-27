import { StaleOrderError } from '@core/chefChanges'
import { RefusedError } from '@core/orderInput'
import { describe, expect, it } from 'vitest'

import { ConnectionError } from '../connectionError'
import { toProblem } from '../problem'

describe('a failed action, in one shape', () => {
  it('tells no answer, a refusal, a change made meanwhile, and anything else apart', () => {
    expect(toProblem(new ConnectionError())).toEqual({ kind: 'offline' })
    expect(toProblem(new RefusedError('closed'))).toEqual({ kind: 'refused', refusal: 'closed', detail: 'closed' })
    expect(toProblem(new RefusedError('stale'))).toEqual({ kind: 'stale' })
    expect(toProblem(new StaleOrderError())).toEqual({ kind: 'stale' })
    expect(toProblem(new Error('boom'))).toEqual({ kind: 'failed' })
  })
})
