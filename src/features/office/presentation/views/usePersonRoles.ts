import { computed } from 'vue'

import { roleKindOf } from '@core/permissions'

import { useRoleChange, useRolesQuery } from '../../data/queries'
import type { ClientPerson, PersonRoleChoice } from '../../model/clients'
import { useRoleWords } from './useRoleWords'

/**
 * The roles a client's person may hold (those that open ordering, Cliente first), and giving a person
 * the ones chosen on their form once the person is saved: their own role, then each location where
 * it changed, one after the other.
 */
export function usePersonRoles() {
  const roles = useRolesQuery()
  const change = useRoleChange()
  const words = useRoleWords()

  const choices = computed(() =>
    (roles.data.value ?? [])
      .filter((role) => roleKindOf(role.permissions) === 'customer')
      .sort((a, b) => Number(b.ready === 'customer') - Number(a.ready === 'customer'))
      .map((role) => ({ id: role.id, name: words.roleName(role), about: words.about(role) })),
  )
  const roleName = (id: string) => choices.value.find((role) => role.id === id)?.name

  /** `where` is where they order now: a location taken off them took its role with it. */
  async function apply(memberId: string, wanted: PersonRoleChoice, where: { all: boolean; locations: string[] }, before?: Pick<ClientPerson, 'roleId' | 'locationRoles'>) {
    if (wanted.roleId && wanted.roleId !== before?.roleId) await change.mutateAsync({ kind: 'member', memberId, roleId: wanted.roleId })
    const orders = (locationId: string) => where.all || where.locations.includes(locationId)
    const places = new Set([...Object.keys(wanted.locationRoles), ...Object.keys(before?.locationRoles ?? {})].filter(orders))
    for (const locationId of places) {
      const roleId = wanted.locationRoles[locationId] ?? null
      if (roleId !== (before?.locationRoles[locationId] ?? null)) await change.mutateAsync({ kind: 'location', memberId, locationId, roleId })
    }
  }

  return { choices, roleName, apply, saving: change.isPending }
}
