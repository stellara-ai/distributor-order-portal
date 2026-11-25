import type { RouteRecordRaw } from 'vue-router'

const view = () => import('./presentation/views/SignView.vue')

/** Beside the office's orders: the business's own device, handed over; and marking delivered without signing here. */
export const officeSigning: RouteRecordRaw[] = [
  { path: 'orders/:reference/sign', name: 'office-sign', component: view, props: ({ params }) => ({ reference: params.reference, role: 'staff' }) },
  { path: 'orders/:reference/deliver', name: 'office-deliver', component: view, props: ({ params }) => ({ reference: params.reference, role: 'staff', mark: true }) },
  { path: 'orders/:reference/photo', name: 'office-photo', component: () => import('./presentation/views/PhotoView.vue'), props: true },
]

/** Beside the chef's orders: the client's own phone or computer. */
export const clientSigning: RouteRecordRaw = { path: 'sign/:reference', name: 'order-sign', component: view, props: ({ params }) => ({ reference: params.reference, role: 'client' }) }
