import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { changeSettings, readSettings, setBrandImage, type SettingsStore } from '../settings.ts'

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
    keepBrandImage: vi.fn(async (kind: string) => `biz/${kind}-1.png`),
    may: vi.fn(async () => true),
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

  it('asks first for the next order number, and takes only a whole number above zero', async () => {
    const store = storeWith({ ...ready, 'orders.nextNumber': 1115 })
    expect(await refusal(changeSettings(store, { changes: [{ key: 'orders.nextNumber', value: 5000 }] }))).toBe('needs_confirmation')
    expect(await refusal(changeSettings(store, { changes: [{ key: 'orders.nextNumber', value: 0 }], confirmed: true }))).toBe('invalid')
    expect(await refusal(changeSettings(store, { changes: [{ key: 'orders.nextNumber', value: 12.5 }], confirmed: true }))).toBe('invalid')
    await changeSettings(store, { changes: [{ key: 'orders.nextNumber', value: 5000 }], confirmed: true })
    expect(store.save).toHaveBeenCalledWith({ 'orders.nextNumber': 5000 }, { 'orders.nextNumber': 1115 }, false)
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
    expect(await refusal(changeSettings(storeWith(ready), { changes: [{ key: 'invoices.color', value: 1 }] }))).toBe('invalid')
  })

  it('passes on the refusal of someone who is not the office', async () => {
    const store = storeWith(ready, { editor: vi.fn(async () => Promise.reject(new RefusedError('not_allowed'))) })
    expect(await refusal(readSettings(store))).toBe('not_allowed')
    expect(await refusal(changeSettings(store, { changes: [{ key: 'invoices.waitMinutes', value: 0 }] }))).toBe('not_allowed')
  })
})

/** A PNG header of the given size, as base64: enough for the checks. */
function png(width: number, height: number): string {
  const bytes = new Uint8Array(33)
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const view = new DataView(bytes.buffer)
  view.setUint32(16, width)
  view.setUint32(20, height)
  return btoa(String.fromCharCode(...bytes))
}

describe('using the default look', () => {
  it('sends a cleared brand setting as null, so the database removes it', async () => {
    const store = storeWith({ ...ready, 'brand.logo': 'biz/logo-1.png' })
    await changeSettings(store, { changes: [{ key: 'brand.logo', value: null }] })
    expect(store.save).toHaveBeenCalledWith({ 'brand.logo': null }, { 'brand.logo': 'biz/logo-1.png' }, false)
  })
})

describe('brand images', () => {
  it('keeps a logo and sets it', async () => {
    const store = storeWith(ready)
    await expect(setBrandImage(store, { kind: 'logo', data: png(800, 200) })).resolves.toEqual({ path: 'biz/logo-1.png' })
    expect(store.save).toHaveBeenCalledWith({ 'brand.logo': 'biz/logo-1.png' }, { 'brand.logo': undefined }, false)
  })

  it('keeps a logo for dark screens apart from the light one', async () => {
    const store = storeWith(ready)
    await expect(setBrandImage(store, { kind: 'logoDark', data: png(800, 200) })).resolves.toEqual({ path: 'biz/logoDark-1.png' })
    expect(store.save).toHaveBeenCalledWith({ 'brand.logoDark': 'biz/logoDark-1.png' }, { 'brand.logoDark': undefined }, false)
  })

  it('takes only a square PNG of at least 512 for the app icon, and refuses what is not an image', async () => {
    expect(await refusal(setBrandImage(storeWith(ready), { kind: 'icon', data: png(512, 300) }))).toBe('invalid')
    expect(await refusal(setBrandImage(storeWith(ready), { kind: 'icon', data: png(256, 256) }))).toBe('invalid')
    await expect(setBrandImage(storeWith(ready), { kind: 'icon', data: png(1024, 1024) })).resolves.toMatchObject({ path: 'biz/icon-1.png' })
    expect(await refusal(setBrandImage(storeWith(ready), { kind: 'logo', data: btoa('not an image at all') }))).toBe('invalid')
  })
})
