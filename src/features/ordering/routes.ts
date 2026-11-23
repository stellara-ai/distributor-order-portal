import { type RouteRecordRaw, START_LOCATION } from 'vue-router'

import { type StartView, usePreferencesStore } from '@/shared/preferences'

/**
 * Where ordering opens. The person's preference applies only when the app is
 * opened; after that the switch at the top always reaches the usual list.
 */
export function openingView(situation: { openingTheApp: boolean; startView: StartView }): 'order-catalog' | undefined {
  return situation.openingTheApp && situation.startView === 'all' ? 'order-catalog' : undefined
}

/**
 * The client's ordering screens. They sit under a parent route that provides
 * the ordering source: the prototype now, the signed-in Supabase source later.
 */
export const orderingScreens: RouteRecordRaw[] = [
  {
    path: '',
    name: 'order-usual',
    component: () => import('./presentation/views/UsualView.vue'),
    beforeEnter: (_to, from) => {
      const name = openingView({ openingTheApp: from === START_LOCATION, startView: usePreferencesStore().startView })
      return name ? { name, replace: true } : true
    },
  },
  { path: 'catalog', name: 'order-catalog', component: () => import('./presentation/views/CatalogView.vue') },
  { path: 'review', name: 'order-review', component: () => import('./presentation/views/ReviewView.vue') },
  { path: 'sent/:reference', name: 'order-sent', component: () => import('./presentation/views/SentView.vue'), props: true },
  { path: 'history', name: 'order-history', component: () => import('./presentation/views/HistoryView.vue') },
]
