import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { changeMember, inviteMember, removePrinter, savePrinter, type TeamStore } from '../team.ts'

const office = { id: '7f1c1f0e-1d2a-4c55-9a3e-2f0a6b8d9c01', name: 'Olga', email: 'olga@example.com', role: 'admin' as const, roleId: 'role-admin', you: true }
const printer = { id: '7f1c1f0e-1d2a-4c55-9a3e-2f0a6b8d9c09', name: 'Front desk', email: 'desk@print.example.com', isDefault: true }

function storeWith(overrides: Partial<TeamStore> = {}) {
  return {
    members: vi.fn(async () => [office]),
    signInFor: vi.fn(async () => 'user-1'),
    addMember: vi.fn(async () => 'member-1'),
    changeMember: vi.fn(async () => undefined),
    printers: vi.fn(async () => [printer]),
    savePrinter: vi.fn(async () => 'printer-2'),
    removePrinter: vi.fn(async () => undefined),
    ...overrides,
  }
}

const refusal = (work: Promise<unknown>) => work.then(() => 'allowed', (error: unknown) => (error instanceof RefusedError ? error.refusal : error))

describe('the office and its drivers', () => {
  it('adds someone with a sign-in, the email in small letters', async () => {
    const store = storeWith()
    await expect(inviteMember(store, { name: ' Marco ', email: 'Marco@Example.com', role: 'driver' })).resolves.toEqual({ id: 'member-1' })
    expect(store.signInFor).toHaveBeenCalledWith('marco@example.com')
    expect(store.addMember).toHaveBeenCalledWith({ name: 'Marco', email: 'marco@example.com', phone: '', role: 'driver', language: 'es', userId: 'user-1' })
  })

  it('refuses a chef, a bad email, and a change to someone not in the business', async () => {
    expect(await refusal(inviteMember(storeWith(), { name: 'Ana', email: 'ana@example.com', role: 'client' }))).toBe('invalid')
    expect(await refusal(inviteMember(storeWith(), { name: 'Ana', email: 'ana', role: 'admin' }))).toBe('invalid')
    expect(await refusal(changeMember(storeWith(), { id: '7f1c1f0e-1d2a-4c55-9a3e-2f0a6b8d9c99', name: 'X', role: 'admin' }))).toBe('not_allowed')
  })

  it("passes on the database's refusal to remove the last person in the office", async () => {
    const store = storeWith({ changeMember: vi.fn(async () => Promise.reject(new RefusedError('last_office_member'))) })
    expect(await refusal(changeMember(store, { id: office.id, name: 'Olga', role: 'admin', remove: true }))).toBe('last_office_member')
  })
})

describe('printers', () => {
  it('makes the first printer the default', async () => {
    const store = storeWith({ printers: vi.fn(async () => []) })
    await savePrinter(store, { name: 'Brother', email: 'brother@print.example.com' })
    expect(store.savePrinter).toHaveBeenCalledWith({ name: 'Brother', email: 'brother@print.example.com', isDefault: true })
  })

  it('keeps another printer the default unless asked, and refuses an address that is not one', async () => {
    const store = storeWith()
    await savePrinter(store, { name: 'Epson', email: 'epson@print.example.com' })
    expect(store.savePrinter).toHaveBeenCalledWith({ name: 'Epson', email: 'epson@print.example.com', isDefault: false })
    expect(await refusal(savePrinter(store, { name: 'Epson', email: 'not an address' }))).toBe('invalid')
    await removePrinter(store, { id: printer.id })
    expect(store.removePrinter).toHaveBeenCalledWith(printer.id)
  })
})
