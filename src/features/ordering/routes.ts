import type { RouteRecordRaw } from 'vue-router'

/**
 * The client's ordering screens. They sit under a parent route that provides
 * the ordering source: the prototype now, the signed-in Supabase source later.
 */
export const orderingScreens: RouteRecordRaw[] = [
  { path: '', name: 'order-usual', component: () => import('./presentation/UsualView.vue') },
  { path: 'catalog', name: 'order-catalog', component: () => import('./presentation/CatalogView.vue') },
  { path: 'review', name: 'order-review', component: () => import('./presentation/ReviewView.vue') },
  { path: 'sent/:reference', name: 'order-sent', component: () => import('./presentation/SentView.vue'), props: true },
  { path: 'history', name: 'order-history', component: () => import('./presentation/HistoryView.vue') },
]
