import type { RouteRecordRaw } from 'vue-router'

declare module 'vue-router' {
  interface RouteMeta {
    /** Opens without signing in. */
    public?: boolean
  }
}

export const sessionScreens: RouteRecordRaw[] = [
  { path: '/sign-in', name: 'sign-in', component: () => import('./presentation/views/SignInView.vue'), meta: { public: true } },
  { path: '/', name: 'home', component: () => import('./presentation/views/HomeView.vue') },
]
