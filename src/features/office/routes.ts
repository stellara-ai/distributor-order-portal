import type { RouteRecordRaw } from 'vue-router'

/**
 * The office's order screens. On a desk the inbox is the table beside the open
 * order; on a phone it is "Confirm and next", with the full list and a single
 * order as their own screens.
 */
export const officeScreens: RouteRecordRaw[] = [
  { path: '', name: 'office-inbox', component: () => import('./presentation/views/OfficeInboxView.vue'), meta: { depth: 0 } },
  { path: 'all', name: 'office-all', component: () => import('./presentation/views/OfficeListView.vue'), meta: { depth: 0 } },
  { path: 'settings', name: 'office-settings', component: () => import('./presentation/views/SettingsView.vue'), meta: { depth: 1 } },
  { path: 'settings/delivery-times', name: 'office-delivery-times', component: () => import('./presentation/views/DeliveryTimesView.vue'), meta: { depth: 3 } },
  { path: 'settings/roles/:roleId', name: 'office-role', component: () => import('./presentation/views/RoleView.vue'), props: true, meta: { depth: 3 } },
  { path: 'settings/clients/:clientId', name: 'office-client', component: () => import('./presentation/views/ClientView.vue'), props: true, meta: { depth: 3 } },
  { path: 'settings/routes/:routeId', name: 'office-route', component: () => import('./presentation/views/RouteView.vue'), props: true, meta: { depth: 3 } },
  { path: 'settings/:section', name: 'office-settings-section', component: () => import('./presentation/views/SettingsView.vue'), props: true, meta: { depth: 2 } },
  {
    path: 'orders/:reference',
    name: 'office-order',
    component: () => import('./presentation/views/OfficeOrderView.vue'),
    props: true,
    meta: { depth: 1 },
  },
]
