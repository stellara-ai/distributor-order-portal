import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { isPermission, isWholeRole, needsClient, permissions, readyRoles, roleKindOf } from '../permissions.ts'

describe('the one list of permissions', () => {
  it('has each permission once, and every ready-made role holds only those', () => {
    expect(new Set(permissions).size).toBe(permissions.length)
    for (const held of Object.values(readyRoles)) for (const permission of held) expect(isPermission(permission)).toBe(true)
  })

  it('is the list the database checks against', () => {
    const folder = join(__dirname, '../../../../migrations')
    const latest = readdirSync(folder).filter((file) => readFileSync(join(folder, file), 'utf8').includes('function private.permission_ok')).sort().at(-1)
    expect(latest).toBeDefined()
    const sql = readFileSync(join(folder, latest ?? ''), 'utf8')
    const listed = [...(sql.split('function private.permission_ok')[1]?.split('$$')[1] ?? '').matchAll(/'([a-z]+\.[a-z]+)'/g)].map((match) => match[1])
    expect(new Set(listed)).toEqual(new Set(permissions))
  })

  it('says when a role needs a client', () => {
    expect(needsClient(readyRoles.customer)).toBe(true)
    expect(needsClient(readyRoles.billing)).toBe(false)
  })
})

describe('team and customer roles', () => {
  it('reads a role’s kind from what it holds', () => {
    expect(roleKindOf(['office.open', 'prices.set'])).toBe('team')
    expect(roleKindOf([])).toBe('team')
    expect(roleKindOf(['order.open'])).toBe('customer')
  })

  it('takes a role that is wholly one kind, never one that mixes them', () => {
    expect(isWholeRole(['settings.manage', 'drive.open'])).toBe(true)
    expect(isWholeRole(['order.open', 'orders.place', 'deliveries.sign'])).toBe(true)
    expect(isWholeRole(['settings.manage', 'order.open'])).toBe(false)
    expect(isWholeRole(['orders.place'])).toBe(false)
  })

  it('keeps every ready-made role wholly one kind', () => {
    for (const held of Object.values(readyRoles)) expect(isWholeRole(held)).toBe(true)
  })
})
