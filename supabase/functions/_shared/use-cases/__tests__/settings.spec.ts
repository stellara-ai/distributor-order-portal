import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { changeSettings, readSettings, type SettingsStore } from '../settings.ts'

const ready = {
  'business.name': 'Mercado',
  'business.address': ['1 Main St'],
  'business.phone': '+13055550100',
  'business.email': 'office@mercado.example.com',
  'deliveries.weekdays': [1, 2, 3],
}

function storeWith(values: Record<string, unknown>, overrides: Partial<SettingsStore> = {}) {
  return {
    editor: vi.fn(async () => 'admin' as const),
    read: vi.fn(async () => ({ values, facts: { officeUsers: 1 }, onboarded: false })),
    save: vi.fn(async () => undefined),
    ...overrides,
  }
}

const refusal = (work: Promise<unknown>) => work.then(() => 'allowed', (error: unknown) => (error instanceof RefusedError ? error.refusal : error))

describe('changing settings', () => {
  it('saves what passed, with what it was, and marks setup complete the first time it is', async () => {
    const store = storeWith(ready)
    await expect(changeSettings(store, { changes: [{ key: 'invoices.firstNumber', value: 1500 }], confirmed: true })).resolves.toEqual({ saved: ['invoices.firstNumber'], setupComplete: true })
    expect(store.save).toHaveBeenCalledWith({ 'invoices.firstNumber': 1500 }, { 'invoices.firstNumber': undefined }, true)
  })

  it('asks first for a change about money or numbering', async () => {
    const store = storeWith(ready)
    expect(await refusal(changeSettings(store, { changes: [{ key: 'invoices.firstNumber', value: 1500 }] }))).toBe('needs_confirmation')
    expect(store.save).not.toHaveBeenCalled()
  })

  it('checks each change against the ones before it, all or nothing', async () => {
    const store = storeWith(ready)
    // Per-client numbering hides the first number, so setting it after is refused, and nothing is saved.
    expect(await refusal(changeSettings(store, { changes: [{ key: 'invoices.numbering', value: 'per_client' }, { key: 'invoices.firstNumber', value: 9 }], confirmed: true }))).toBe('invalid')
    expect(store.save).not.toHaveBeenCalled()
  })

  it('saves a plain change at once, and refuses a bad value or an unknown setting', async () => {
    const store = storeWith(ready)
    await changeSettings(store, { changes: [{ key: 'invoices.waitMinutes', value: 0 }] })
    expect(store.save).toHaveBeenCalledWith({ 'invoices.waitMinutes': 0 }, { 'invoices.waitMinutes': 2 }, false)
    expect(await refusal(changeSettings(storeWith(ready), { changes: [{ key: 'invoices.waitMinutes', value: 30 }] }))).toBe('invalid')
    expect(await refusal(changeSettings(storeWith(ready), { changes: [{ key: 'invoices.colour', value: 1 }] }))).toBe('invalid')
  })

  it('passes on the refusal of someone who is not the office', async () => {
    const store = storeWith(ready, { editor: vi.fn(async () => Promise.reject(new RefusedError('not_allowed'))) })
    expect(await refusal(readSettings(store))).toBe('not_allowed')
    expect(await refusal(changeSettings(store, { changes: [{ key: 'invoices.waitMinutes', value: 0 }] }))).toBe('not_allowed')
  })
})
