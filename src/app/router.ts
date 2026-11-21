import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'

import { officeScreens } from '@/features/office'
import { orderingScreens } from '@/features/ordering'

import StartView from './StartView.vue'

// The prototypes (the chef's ordering and the office's orders) run on invented
// data, so they exist only in local and staging builds. In a production build this
// branch is removed, with its data.
const prototypeRoutes: RouteRecordRaw[] =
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
          ],
        },
      ]

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    ...prototypeRoutes,
    { path: '/', name: 'start', component: StartView },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('./NotFoundView.vue'),
    },
  ],
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
})
