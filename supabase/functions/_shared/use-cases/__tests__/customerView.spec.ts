import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { type CustomerViewStore, seeAsCustomer } from '../customerView.ts'

const location = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'
const view = { locationId: location, locationName: 'Main kitchen', clientId: '3f1d2c4e-1111-4c51-9b8b-1f0e8f8f2a11', clientName: 'The hospital group' }

describe('see as a customer', () => {
  it('opens a location of the business as its people see it', async () => {
    const store: CustomerViewStore = { startView: vi.fn(async () => view) }
    expect(await seeAsCustomer(store, { locationId: location })).toEqual(view)
    expect(store.startView).toHaveBeenCalledWith(location)
  })

  it('refuses someone who may not open the office, or a location not theirs', async () => {
    await expect(seeAsCustomer({ startView: vi.fn(async () => undefined) }, { locationId: location })).rejects.toEqual(new RefusedError('not_allowed'))
  })

  it('refuses what is not a location id', async () => {
    const store: CustomerViewStore = { startView: vi.fn(async () => view) }
    await expect(seeAsCustomer(store, { locationId: 'kitchen' })).rejects.toBeInstanceOf(RefusedError)
    expect(store.startView).not.toHaveBeenCalled()
  })
})
