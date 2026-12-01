import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { changeCustomer, clientDetail, type ClientStore, inviteCustomer, saveClient, saveLocation } from '../clients.ts'

const a = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'
const b = '3f1d2c4e-1111-4c51-9b8b-1f0e8f8f2a11'
const user = '9a8b7c6d-2222-4c51-9b8b-1f0e8f8f2a12'

function store(overrides: Partial<ClientStore> = {}): ClientStore {
  return {
    clients: vi.fn(async () => []),
    client: vi.fn(async () => undefined),
    saveClient: vi.fn(async () => a),
    saveLocation: vi.fn(async () => b),
    signInFor: vi.fn(async () => user),
    addPerson: vi.fn(async () => b),
    changePerson: vi.fn(async () => undefined),
    ...overrides,
  }
}

describe('the office’s clients', () => {
  it('keeps a client with its billing lines trimmed, empty ones left out, and the business’s language by default', async () => {
    const clients = store()
    await saveClient(clients, { name: ' Bayfront hotel ', billingAddress: ['100 Bay Rd', '  ', 'Miami FL'] })
    expect(clients.saveClient).toHaveBeenCalledWith({ name: 'Bayfront hotel', billingAddress: ['100 Bay Rd', 'Miami FL'], billingPlace: null, language: null, active: true })
  })

  it('keeps a location with its emails lowercased, each once', async () => {
    const clients = store()
    await saveLocation(clients, { clientId: a, name: 'Banquet', email: 'Front@Hotel.example.com', notify: ['Chef@Hotel.example.com', 'chef@hotel.example.com'] })
    expect(clients.saveLocation).toHaveBeenCalledWith(expect.objectContaining({ email: 'front@hotel.example.com', notify: ['chef@hotel.example.com'], phone: '', address: [] }))
  })

  it('gives a client’s person a sign-in and their locations', async () => {
    const clients = store()
    expect(await inviteCustomer(clients, { clientId: a, name: 'Ana Ruiz', email: 'Ana@Hotel.example.com', all: false, locations: [b, b] })).toEqual({ id: b })
    expect(clients.signInFor).toHaveBeenCalledWith('ana@hotel.example.com')
    expect(clients.addPerson).toHaveBeenCalledWith(expect.objectContaining({ userId: user, email: 'ana@hotel.example.com', all: false, locations: [b], language: 'es' }))
  })

  it.each([
    ['a person with no location', () => inviteCustomer(store(), { clientId: a, name: 'Ana', email: 'ana@hotel.example.com', all: false, locations: [] })],
    ['a change leaving no location', () => changeCustomer(store(), { id: b, name: 'Ana', all: false, locations: [] })],
    ['an empty name', () => saveClient(store(), { name: '  ' })],
    ['four billing lines', () => saveClient(store(), { name: 'X', billingAddress: ['1', '2', '3', '4'] })],
    ['a bad email', () => inviteCustomer(store(), { clientId: a, name: 'Ana', email: 'ana', all: true })],
    ['a client not the business’s', () => clientDetail(store(), { id: a })],
  ])('refuses %s', async (_, call) => {
    await expect(call()).rejects.toBeInstanceOf(RefusedError)
  })

  it('takes a person out without asking for their locations', async () => {
    const clients = store()
    await changeCustomer(clients, { id: b, name: 'Ana', all: false, locations: [], remove: true })
    expect(clients.changePerson).toHaveBeenCalledWith(expect.objectContaining({ remove: true }))
  })
})
