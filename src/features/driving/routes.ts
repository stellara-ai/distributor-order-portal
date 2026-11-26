import type { RouteRecordRaw } from 'vue-router'

/** The driver's screens: what to load, the day's stops, and one stop. The day is in the link (`?day=`). */
export const drivingScreens: RouteRecordRaw[] = [
  { path: '', name: 'drive-load', component: () => import('./presentation/views/LoadView.vue'), meta: { depth: 0, tabs: 'drive' } },
  { path: 'stops', name: 'drive-stops', component: () => import('./presentation/views/StopsView.vue'), meta: { depth: 0, tabs: 'drive' } },
  { path: 'stops/:place', name: 'drive-stop', component: () => import('./presentation/views/StopView.vue'), props: true, meta: { depth: 1 } },
]
