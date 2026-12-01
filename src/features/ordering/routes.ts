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
    meta: { tabs: 'order', depth: 0 },
    beforeEnter: (_to, from) => {
      // Signing in, and the page it leads through, open the app too.
      const openingTheApp = from === START_LOCATION || from.name === 'home' || from.name === 'sign-in'
      const name = openingView({ openingTheApp, startView: usePreferencesStore().startView })
      return name ? { name, replace: true } : true
    },
  },
  { path: 'catalog', name: 'order-catalog', component: () => import('./presentation/views/CatalogView.vue'), meta: { tabs: 'order', depth: 0 } },
  // One step in from the lists: it arrives from the side, and Add product takes it back the same way.
  { path: 'review', name: 'order-review', component: () => import('./presentation/views/ReviewView.vue'), meta: { depth: 1 } },
  { path: 'sent/:reference', name: 'order-sent', component: () => import('./presentation/views/SentView.vue'), props: true },
  // Opened from the lists, so it arrives from the side and goes back the same way, as the office's orders do.
  { path: 'history', name: 'order-history', component: () => import('./presentation/views/HistoryView.vue'), meta: { depth: 1 } },
]
