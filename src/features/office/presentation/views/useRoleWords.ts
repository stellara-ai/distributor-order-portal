import { useI18n } from 'vue-i18n'

import type { Permission, PermissionGroup, ReadyRole } from '@core/permissions'

/** How roles read to a person: a role's name and line (a ready-made one's in the reader's language until the business writes its own), each permission's name and line, each group's name. */
export function useRoleWords() {
  const { t } = useI18n()

  const ready: Record<ReadyRole, () => string> = {
    admin: () => t('businessSettings.roles.ready.admin'),
    billing: () => t('businessSettings.roles.ready.billing'),
    driver: () => t('businessSettings.roles.ready.driver'),
    customer: () => t('businessSettings.roles.ready.customer'),
    customer_view: () => t('businessSettings.roles.ready.customer_view'),
  }
  const about: Record<ReadyRole, () => string> = {
    admin: () => t('businessSettings.roles.readyAbout.admin'),
    billing: () => t('businessSettings.roles.readyAbout.billing'),
    driver: () => t('businessSettings.roles.readyAbout.driver'),
    customer: () => t('businessSettings.roles.readyAbout.customer'),
    customer_view: () => t('businessSettings.roles.readyAbout.customer_view'),
  }
  const groups: Record<PermissionGroup, () => string> = {
    office: () => t('businessSettings.roles.groups.office'),
    business: () => t('businessSettings.roles.groups.business'),
    delivery: () => t('businessSettings.roles.groups.delivery'),
    ordering: () => t('businessSettings.roles.groups.ordering'),
  }
  const labels: Record<Permission, () => string> = {
    'office.open': () => t('businessSettings.roles.permissions.office_open.label'),
    'orders.edit': () => t('businessSettings.roles.permissions.orders_edit.label'),
    'orders.invoice': () => t('businessSettings.roles.permissions.orders_invoice.label'),
    'prices.set': () => t('businessSettings.roles.permissions.prices_set.label'),
    'products.manage': () => t('businessSettings.roles.permissions.products_manage.label'),
    'payments.manage': () => t('businessSettings.roles.permissions.payments_manage.label'),
    'settings.manage': () => t('businessSettings.roles.permissions.settings_manage.label'),
    'team.manage': () => t('businessSettings.roles.permissions.team_manage.label'),
    'clients.manage': () => t('businessSettings.roles.permissions.clients_manage.label'),
    'routes.manage': () => t('businessSettings.roles.permissions.routes_manage.label'),
    'printing.manage': () => t('businessSettings.roles.permissions.printing_manage.label'),
    'drive.open': () => t('businessSettings.roles.permissions.drive_open.label'),
    'loading.mark': () => t('businessSettings.roles.permissions.loading_mark.label'),
    'deliveries.record': () => t('businessSettings.roles.permissions.deliveries_record.label'),
    'order.open': () => t('businessSettings.roles.permissions.order_open.label'),
    'orders.place': () => t('businessSettings.roles.permissions.orders_place.label'),
    'orders.change': () => t('businessSettings.roles.permissions.orders_change.label'),
    'deliveries.sign': () => t('businessSettings.roles.permissions.deliveries_sign.label'),
  }
  const hints: Partial<Record<Permission, () => string>> = {
    'prices.set': () => t('businessSettings.roles.permissions.prices_set.hint'),
    'products.manage': () => t('businessSettings.roles.permissions.products_manage.hint'),
    'payments.manage': () => t('businessSettings.roles.permissions.payments_manage.hint'),
    'office.open': () => t('businessSettings.roles.permissions.office_open.hint'),
    'orders.edit': () => t('businessSettings.roles.permissions.orders_edit.hint'),
    'settings.manage': () => t('businessSettings.roles.permissions.settings_manage.hint'),
    'clients.manage': () => t('businessSettings.roles.permissions.clients_manage.hint'),
    'drive.open': () => t('businessSettings.roles.permissions.drive_open.hint'),
    'order.open': () => t('businessSettings.roles.permissions.order_open.hint'),
    'orders.change': () => t('businessSettings.roles.permissions.orders_change.hint'),
    'deliveries.sign': () => t('businessSettings.roles.permissions.deliveries_sign.hint'),
  }

  return {
    roleName: (role: { ready?: ReadyRole; name?: string }) => role.name ?? (role.ready ? ready[role.ready]() : ''),
    /** What a role is for: the business's line, else a ready-made role's own. */
    about: (role: { ready?: ReadyRole; description?: string }) => role.description ?? (role.ready ? about[role.ready]() : ''),
    /** A ready-made role's own line, shown until the business writes one. */
    readyAbout: (role: { ready?: ReadyRole }) => (role.ready ? about[role.ready]() : ''),
    group: (id: PermissionGroup) => groups[id](),
    label: (permission: Permission) => labels[permission](),
    hint: (permission: Permission) => hints[permission]?.() ?? '',
  }
}
