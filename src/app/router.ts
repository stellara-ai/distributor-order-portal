import { createRouter, createWebHistory } from 'vue-router'

import StartView from './StartView.vue'

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'start', component: StartView },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('./NotFoundView.vue'),
    },
  ],
})
