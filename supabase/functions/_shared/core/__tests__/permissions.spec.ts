import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { isPermission, needsClient, permissions, readyRoles } from '../permissions.ts'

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
