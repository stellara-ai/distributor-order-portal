import type { RouteRecordRaw } from 'vue-router'

/**
 * The client's ordering screens. They sit under a parent route that provides
 * the ordering source: the prototype now, the signed-in Supabase source later.
 *
 * Two tabs (owner, 2026-12-11): Products, the location's usual list above the whole catalog, and
 * Favorites. The route keeps its old name, `order-usual`; the old catalog address leads to Products,
 * keeping its search and category, so links already sent still open.
 */
export const orderingScreens: RouteRecordRaw[] = [
  { path: '', name: 'order-usual', component: () => import('./presentation/views/ProductsView.vue'), meta: { tabs: 'order', depth: 0 } },
  { path: 'favorites', name: 'order-favorites', component: () => import('./presentation/views/FavoritesView.vue'), meta: { tabs: 'order', depth: 0 } },
  { path: 'catalog', name: 'order-catalog', redirect: (to) => ({ name: 'order-usual', query: to.query }) },
  // One step in from the lists: it arrives from the side, and Add product takes it back the same way.
  { path: 'review', name: 'order-review', component: () => import('./presentation/views/ReviewView.vue'), meta: { depth: 1 } },
  { path: 'sent/:reference', name: 'order-sent', component: () => import('./presentation/views/SentView.vue'), props: true },
  // Opened from the lists, so it arrives from the side and goes back the same way, as the office's orders do.
  { path: 'history', name: 'order-history', component: () => import('./presentation/views/HistoryView.vue'), meta: { depth: 1 } },
]
