import { useI18n } from 'vue-i18n'

import type { Permission } from '@core/permissions'

/** Each permission's name as Business → Roles shows it, in the reader's language: one source for every screen that names one. */
export function usePermissionWords() {
  const { t, locale } = useI18n()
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
    'routes.assignable': () => t('businessSettings.roles.permissions.routes_assignable.label'),
    'loading.mark': () => t('businessSettings.roles.permissions.loading_mark.label'),
    'deliveries.record': () => t('businessSettings.roles.permissions.deliveries_record.label'),
    'order.open': () => t('businessSettings.roles.permissions.order_open.label'),
    'orders.place': () => t('businessSettings.roles.permissions.orders_place.label'),
    'orders.change': () => t('businessSettings.roles.permissions.orders_change.label'),
    'deliveries.sign': () => t('businessSettings.roles.permissions.deliveries_sign.label'),
  }
  const label = (permission: Permission) => labels[permission]()
  return {
    label,
    /** Several permissions, any one of which will do: "Settings, Team or Products". */
    anyOf: (permissions: readonly Permission[]) => new Intl.ListFormat(locale.value, { type: 'disjunction' }).format(permissions.map(label)),
  }
}
