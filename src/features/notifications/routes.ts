import type { RouteRecordRaw } from 'vue-router'

/** Public pages, opened without signing in: agreeing to text messages from the business. */
export const smsScreens: RouteRecordRaw[] = [{ path: '/sms', name: 'sms-opt-in', component: () => import('./presentation/views/SmsOptInView.vue'), meta: { public: true } }]
