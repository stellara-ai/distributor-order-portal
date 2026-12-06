import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { removeRole, type RoleStore, saveRole, setLocationRole, setMemberRole } from '../roles.ts'

const a = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'
const b = '3f1d2c4e-1111-4c51-9b8b-1f0e8f8f2a11'

function store(overrides: Partial<RoleStore> = {}): RoleStore {
  return {
    roles: vi.fn(async () => []),
    saveRole: vi.fn(async () => a),
    removeRole: vi.fn(async () => undefined),
    setMemberRole: vi.fn(async () => undefined),
    setLocationRole: vi.fn(async () => undefined),
    ...overrides,
  }
}

describe('the business’s roles', () => {
  it('makes a role with its permissions, each once', async () => {
    const roles = store()
    expect(await saveRole(roles, { name: ' Precios ', permissions: ['prices.set', 'office.open', 'prices.set'] })).toEqual({ id: a })
    expect(roles.saveRole).toHaveBeenCalledWith({ name: 'Precios', permissions: ['prices.set', 'office.open'] })
  })

  it('saves what a role is for, trimmed', async () => {
    const roles = store()
    await saveRole(roles, { id: a, description: '  Solo factura ', permissions: ['orders.invoice'] })
    expect(roles.saveRole).toHaveBeenCalledWith({ id: a, description: 'Solo factura', permissions: ['orders.invoice'] })
  })

  it('refuses a role that mixes the team’s permissions with a client’s, or a customer role that cannot open ordering', async () => {
    const roles = store()
    await expect(saveRole(roles, { name: 'Todo', permissions: ['settings.manage', 'order.open'] })).rejects.toEqual(new RefusedError('role_kind'))
    await expect(saveRole(roles, { name: 'Firma', permissions: ['deliveries.sign'] })).rejects.toEqual(new RefusedError('role_kind'))
    expect(roles.saveRole).not.toHaveBeenCalled()
    expect(await saveRole(roles, { name: 'Cocina', permissions: ['order.open', 'orders.place'] })).toEqual({ id: a })
  })

  it('changes a role’s permissions and keeps its name when none is given', async () => {
    const roles = store()
    await saveRole(roles, { id: a, permissions: [] })
    expect(roles.saveRole).toHaveBeenCalledWith({ id: a, permissions: [] })
  })

  it.each([
    ['a new role with no name', { permissions: ['office.open'] }],
    ['a permission that does not exist', { name: 'X', permissions: ['orders.delete'] }],
    ['a bad id', { id: 'admin', permissions: [] }],
  ])('refuses %s', async (_, input) => {
    await expect(saveRole(store(), input)).rejects.toBeInstanceOf(RefusedError)
  })

  it('gives a person a role, and another at one location, or takes that back', async () => {
    const roles = store()
    await setMemberRole(roles, { memberId: a, roleId: b })
    expect(roles.setMemberRole).toHaveBeenCalledWith(a, b)
    await setLocationRole(roles, { memberId: a, locationId: b, roleId: null })
    expect(roles.setLocationRole).toHaveBeenCalledWith(a, b, null)
  })

  it('passes on the database’s refusal of a role someone holds, or one leaving no manager', async () => {
    await expect(removeRole(store({ removeRole: vi.fn(async () => Promise.reject(new RefusedError('in_use'))) }), { id: a })).rejects.toMatchObject({ refusal: 'in_use' })
    await expect(saveRole(store({ saveRole: vi.fn(async () => Promise.reject(new RefusedError('last_manager'))) }), { id: a, permissions: [] })).rejects.toMatchObject({ refusal: 'last_manager' })
  })
})
