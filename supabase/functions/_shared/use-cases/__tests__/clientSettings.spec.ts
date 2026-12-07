import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { type ClientSettingsStore, clientSettings, saveClientPayments, saveClientSettings, saveLocationSettings, saveSigningChoices } from '../clientSettings.ts'

const client = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'
const location = '3f1d2c4e-1111-4c51-9b8b-1f0e8f8f2a11'
const refusal = (failure: unknown) => (failure instanceof RefusedError ? failure.refusal : failure)
const none = { order_confirmed: null, order_changed_by_office: null, delivery_moved: null, order_delivered: null, cancel_answered: null, invoice_corrected: null }

function store(overrides: Partial<ClientSettingsStore> = {}): ClientSettingsStore {
  return {
    settings: vi.fn(async () => undefined),
    saveClient: vi.fn(async () => undefined),
    saveLocation: vi.fn(async () => undefined),
    saveSigning: vi.fn(async () => undefined),
    savePayments: vi.fn(async () => undefined),
    ...overrides,
  }
}

describe('a client’s own settings', () => {
  it('sets whether its people sign, or puts the business’s back', async () => {
    const settings = store()
    await saveClientSettings(settings, { clientId: client, clientSigns: false })
    await saveClientSettings(settings, { clientId: client, clientSigns: null })
    expect(settings.saveClient).toHaveBeenNthCalledWith(1, client, false)
    expect(settings.saveClient).toHaveBeenNthCalledWith(2, client, null)
  })

  it('sets a location’s answers, every customer notification named, each yes, no or the business’s', async () => {
    const settings = store()
    await saveLocationSettings(settings, { locationId: location, seesChanges: false, allowances: { ...none, order_delivered: false } })
    expect(settings.saveLocation).toHaveBeenCalledWith(location, { seesChanges: false, everyone: null, tellSigner: null, allowances: { ...none, order_delivered: false } })
    await saveLocationSettings(settings, { locationId: location, seesChanges: null, everyone: true, tellSigner: false, allowances: none })
    expect(settings.saveLocation).toHaveBeenLastCalledWith(location, { seesChanges: null, everyone: true, tellSigner: false, allowances: none })
    expect(await saveLocationSettings(settings, { locationId: location, seesChanges: null, allowances: { ...none, order_new: true } }).catch(refusal)).toBe('invalid')
    expect(await saveLocationSettings(settings, { locationId: location, seesChanges: null, allowances: { order_delivered: true } }).catch(refusal)).toBe('invalid')
  })

  it('sets how a client or one location signs, leaving out what follows the level above', async () => {
    const settings = store()
    await saveSigningChoices(settings, { clientId: client, signing: { arrival: 'reasons', reasons: [{ name: ' Left with security ', needsLook: true }] } })
    expect(settings.saveSigning).toHaveBeenLastCalledWith(client, null, { arrival: 'reasons', reasons: [{ name: 'Left with security', needsLook: true }] })
    await saveSigningChoices(settings, { clientId: client, locationId: location, signing: {} })
    expect(settings.saveSigning).toHaveBeenLastCalledWith(client, location, {})
    expect(await saveSigningChoices(settings, { clientId: client, signing: { problemTypes: false } }).catch(refusal)).toBe('invalid')
    expect(await saveSigningChoices(settings, { clientId: client, signing: { reasons: [{ name: 'A', needsLook: false }, { name: 'a', needsLook: true }] } }).catch(refusal)).toBe('invalid')
    // Every reason says whether it needs a look.
    expect(await saveSigningChoices(settings, { clientId: client, signing: { reasons: ['A'] } }).catch(refusal)).toBe('invalid')
  })

  it('refuses a client not the business’s', async () => {
    expect(await clientSettings(store(), { clientId: client }).catch(refusal)).toBe('not_allowed')
  })
})

describe('a client’s own payment settings', () => {
  it('sets its terms, or puts the business’s back, leaving out what is not named', async () => {
    const settings = store()
    await saveClientPayments(settings, { clientId: client, terms: 15 })
    await saveClientPayments(settings, { clientId: client, terms: null, receipts: false })
    expect(settings.savePayments).toHaveBeenNthCalledWith(1, client, { terms: 15 })
    expect(settings.savePayments).toHaveBeenNthCalledWith(2, client, { terms: null, receipts: false })
  })

  it('refuses terms not offered, a grouping not known, and nothing to change', async () => {
    const settings = store()
    expect(await saveClientPayments(settings, { clientId: client, terms: 10 }).catch(refusal)).toBe('invalid')
    expect(await saveClientPayments(settings, { clientId: client, grouping: 'route' }).catch(refusal)).toBe('invalid')
    expect(await saveClientPayments(settings, { clientId: client }).catch(refusal)).toBe('invalid')
    expect(settings.savePayments).not.toHaveBeenCalled()
  })
})
