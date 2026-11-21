import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'

import { orderingScreens } from '@/features/ordering'

import StartView from './StartView.vue'

// The ordering prototype runs on invented data, so it exists only in local and
// staging builds. In a production build this branch is removed, with its data.
const prototypeRoutes: RouteRecordRaw[] =
  import.meta.env.MODE === 'production'
    ? []
    : [
        { path: '/', redirect: { name: 'order-usual' } },
        {
          path: '/order',
          component: () => import('@/features/ordering/prototype/PrototypeShell.vue'),
          children: orderingScreens,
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
