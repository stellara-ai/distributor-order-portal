import type { RouteRecordRaw } from 'vue-router'

/**
 * The office's order screens. On a desk the inbox is the table beside the open
 * order; on a phone it is "Confirm and next", with the full list and a single
 * order as their own screens.
 */
export const officeScreens: RouteRecordRaw[] = [
  { path: '', name: 'office-inbox', component: () => import('./presentation/views/OfficeInboxView.vue'), meta: { depth: 0, opens: ['orders'] } },
  { path: 'all', name: 'office-all', component: () => import('./presentation/views/OfficeListView.vue'), meta: { depth: 0, opens: ['orders'] } },
  { path: 'settings', name: 'office-settings', component: () => import('./presentation/views/SettingsView.vue'), meta: { depth: 1, opens: ['settings'] } },
  { path: 'settings/delivery-times', name: 'office-delivery-times', component: () => import('./presentation/views/DeliveryTimesView.vue'), meta: { depth: 3, opens: ['settings'], needs: 'settings.manage' } },
  { path: 'settings/roles/:roleId', name: 'office-role', component: () => import('./presentation/views/RoleView.vue'), props: true, meta: { depth: 3, opens: ['settings'], needs: 'team.manage' } },
  { path: 'settings/clients/:clientId/events', name: 'office-client-events', component: () => import('./presentation/views/EventsView.vue'), props: true, meta: { depth: 4, opens: ['settings'], needs: 'clients.manage' } },
  { path: 'settings/clients/:clientId/locations/:locationId/events', name: 'office-location-events', component: () => import('./presentation/views/EventsView.vue'), props: true, meta: { depth: 5, opens: ['settings'], needs: 'clients.manage' } },
  { path: 'settings/clients/:clientId/locations/:locationId', name: 'office-client-location', component: () => import('./presentation/views/ClientLocationView.vue'), props: true, meta: { depth: 4, opens: ['settings'], needs: 'clients.manage' } },
  { path: 'settings/clients/:clientId/people/:personId', name: 'office-client-person', component: () => import('./presentation/views/ClientPersonView.vue'), props: true, meta: { depth: 4, opens: ['settings'], needs: 'clients.manage' } },
  { path: 'settings/clients/:clientId', name: 'office-client', component: () => import('./presentation/views/ClientView.vue'), props: true, meta: { depth: 3, opens: ['settings'], needs: 'clients.manage' } },
  { path: 'settings/users/:memberId', name: 'office-member', component: () => import('./presentation/views/MemberView.vue'), props: true, meta: { depth: 3, opens: ['settings'], needs: 'team.manage' } },
  { path: 'settings/products/:productId', name: 'office-product', component: () => import('./presentation/views/ProductView.vue'), props: true, meta: { depth: 3, opens: ['settings'], needs: 'products.manage' } },
  { path: 'settings/prices/:listId', name: 'office-price-list', component: () => import('./presentation/views/PriceListView.vue'), props: true, meta: { depth: 3, opens: ['settings'], needs: 'prices.set' } },
  { path: 'settings/routes/:routeId', name: 'office-route', component: () => import('./presentation/views/RouteView.vue'), props: true, meta: { depth: 3, opens: ['settings'], needs: 'routes.manage' } },
  { path: 'settings/payments/opening-balance', name: 'office-opening-balance', component: () => import('./presentation/views/OpeningBalanceView.vue'), meta: { depth: 3, opens: ['orders', 'settings'], needs: 'payments.manage' } },
  { path: 'settings/:section', name: 'office-settings-section', component: () => import('./presentation/views/SettingsView.vue'), props: true, meta: { depth: 2, opens: ['settings'] } },
  { path: 'payments', name: 'office-payments', component: () => import('./presentation/views/PaymentsView.vue'), meta: { depth: 1, opens: ['orders'], needs: 'payments.manage' } },
  { path: 'statements/:statementId', name: 'office-statement', component: () => import('./presentation/views/StatementView.vue'), props: true, meta: { depth: 2, opens: ['orders'], needs: 'payments.manage' } },
  { path: 'payments/clients/:clientId', name: 'office-payments-client', component: () => import('./presentation/views/PaymentsClientView.vue'), props: true, meta: { depth: 2, opens: ['orders'], needs: 'payments.manage' } },
  { path: 'payments/:paymentId', name: 'office-payment', component: () => import('./presentation/views/PaymentView.vue'), props: true, meta: { depth: 2, opens: ['orders'], needs: 'payments.manage' } },
  {
    path: 'orders/:reference',
    name: 'office-order',
    component: () => import('./presentation/views/OfficeOrderView.vue'),
    props: true,
    meta: { depth: 1, opens: ['orders'] },
  },
]
