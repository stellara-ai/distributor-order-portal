import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { audienceOf, broughtBy, isPermission, isWholeRole, mayDrive, needsClient, permissions, readyRoles, roleKindOf, withBrought } from '../permissions.ts'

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

describe('who may drive a route', () => {
  it('is said by the role, never guessed from the delivery screens', () => {
    expect(audienceOf(null, ['drive.open', 'routes.assignable', 'loading.mark'])).toBe('driver')
    expect(audienceOf(null, ['drive.open', 'loading.mark', 'deliveries.record'])).toBe('admin')
    expect(audienceOf(null, ['clients.manage'])).toBe('admin')
    expect(audienceOf('client', ['order.open'])).toBe('client')
  })

  it('hears as a driver, someone in the office who may drive too', () => {
    expect(audienceOf(null, ['office.open', 'routes.assignable', 'drive.open'])).toBe('admin')
    expect(mayDrive(null, ['office.open', 'routes.assignable', 'drive.open'])).toBe(true)
    expect(mayDrive(null, [...readyRoles.admin])).toBe(false)
    expect(mayDrive(null, [...readyRoles.driver])).toBe(true)
    expect(mayDrive('client', ['routes.assignable'])).toBe(false)
  })

  it('brings the delivery screens, kept on while it is on', () => {
    expect(withBrought(['routes.assignable'])).toEqual(['routes.assignable', 'drive.open'])
    expect(broughtBy(['routes.assignable', 'drive.open'], 'drive.open')).toBe('routes.assignable')
    expect(broughtBy(['drive.open'], 'drive.open')).toBeUndefined()
  })
})
