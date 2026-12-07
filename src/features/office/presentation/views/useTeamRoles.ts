import { computed } from 'vue'

import { roleKindOf } from '@core/permissions'

import { useRolesQuery } from '../../data/queries'
import { useRoleWords } from './useRoleWords'

const office = ['office.open', 'orders.edit', 'prices.set', 'products.manage', 'payments.manage', 'settings.manage', 'team.manage', 'clients.manage', 'routes.manage', 'printing.manage']

/** The roles one of the office or a driver may hold: those not for a client's people, each saying whether it is the office's. */
export function useTeamRoles() {
  const roles = useRolesQuery()
  const words = useRoleWords()
  return computed(() =>
    (roles.data.value ?? [])
      .filter((role) => roleKindOf(role.permissions) === 'team')
      .map((role) => ({ id: role.id, name: words.roleName(role), office: role.permissions.some((permission) => office.includes(permission)) })),
  )
}
