import type { RouteRecordRaw } from 'vue-router'

import type { Role } from './model'

declare module 'vue-router' {
  interface RouteMeta {
    /** Opens without signing in. */
    public?: boolean
    /** Opens only for someone with one of these roles in a business; anyone else goes home. */
    roles?: readonly Role[]
  }
}

export const sessionScreens: RouteRecordRaw[] = [
  { path: '/sign-in', name: 'sign-in', component: () => import('./presentation/views/SignInView.vue'), meta: { public: true } },
  { path: '/', name: 'home', component: () => import('./presentation/views/HomeView.vue') },
]
