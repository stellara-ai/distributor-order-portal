import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'

import { drivingScreens } from '@/features/driving'
import { smsScreens } from '@/features/notifications'
import { officeScreens } from '@/features/office'
import { orderingScreens } from '@/features/ordering'
import { sessionScreens } from '@/features/session'
import { clientSigning, driverSigning, officeSigning } from '@/features/signing'

import { isDemo } from './demo'

export const demo = import.meta.env.MODE !== 'production' && isDemo(import.meta.env.MODE, location.search, sessionStorage)

// The demo (the chef's ordering and the office's orders on invented data) exists only in
// local and staging builds. In a production build this branch is removed, with its data.
const demoRoutes: RouteRecordRaw[] =
  import.meta.env.MODE === 'production'
    ? []
    : [
        {
          path: '/',
          component: () => import('@/prototype/PrototypeShell.vue'),
          children: [
            { path: '', redirect: { name: 'order-usual' } },
            { path: 'order', children: orderingScreens },
            { path: 'office', children: officeScreens },
            { path: 'drive', children: drivingScreens },
          ],
        },
      ]

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    ...(demo
      ? demoRoutes
      : [
          ...sessionScreens,
          // Each person sees only the screens their permissions open: a driver never opens the office's or a customer's.
          { path: '/order', meta: { opens: ['ordering'] as const }, children: [...orderingScreens, clientSigning] },
          { path: '/office', meta: { opens: ['orders', 'settings'] as const }, children: [...officeScreens, ...officeSigning] },
          { path: '/drive', meta: { opens: ['drive'] as const }, children: [...drivingScreens, ...driverSigning] },
        ] satisfies RouteRecordRaw[]),
    ...smsScreens,
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('./NotFoundView.vue'),
      meta: { public: true },
    },
    // A screen the person's role does not open, shown at the address they asked for (see `session.ts`).
    { path: '/:refused(.*)*', name: 'no-access', component: () => import('./NoAccessView.vue') },
  ],
  // Back and forward return to where the person was; a new screen starts at its top. A change of the
  // query alone (a filter, the order chosen in a list) is the same screen, so nothing scrolls.
  scrollBehavior: (to, from, saved) => saved ?? (to.path === from.path ? false : { top: 0 }),
})
