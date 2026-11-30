import type { RouteRecordRaw } from 'vue-router'

import type { AppPart, Permission } from '@core/permissions'

declare module 'vue-router' {
  interface RouteMeta {
    /** Opens without signing in. */
    public?: boolean
    /** Opens only for someone whose permissions open one of these parts of the app; anyone else goes home. */
    opens?: readonly AppPart[]
    /** Also needs this one permission: a page of one role, client or route. */
    needs?: Permission
  }
}

export const sessionScreens: RouteRecordRaw[] = [
  { path: '/sign-in', name: 'sign-in', component: () => import('./presentation/views/SignInView.vue'), meta: { public: true } },
  { path: '/', name: 'home', component: () => import('./presentation/views/HomeView.vue') },
]
