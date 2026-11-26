import type { RouteRecordRaw } from 'vue-router'

const view = () => import('./presentation/views/SignView.vue')

/** Beside the office's orders: the business's own device, handed over; and marking delivered without signing here. */
export const officeSigning: RouteRecordRaw[] = [
  { path: 'orders/:reference/sign', name: 'office-sign', component: view, props: ({ params }) => ({ reference: params.reference, role: 'staff' }), meta: { depth: 2 } },
  { path: 'orders/:reference/deliver', name: 'office-deliver', component: view, props: ({ params }) => ({ reference: params.reference, role: 'staff', mark: true }), meta: { depth: 2 } },
]

/** Beside the chef's orders: the client's own phone or computer. */
export const clientSigning: RouteRecordRaw = { path: 'sign/:reference', name: 'order-sign', component: view, props: ({ params }) => ({ reference: params.reference, role: 'client' }) }

/** From the driver's stop: the business's own device, handed over to whoever receives; or only marking it delivered, signed on paper. */
export const driverSigning: RouteRecordRaw[] = [
  { path: 'stops/:place/sign/:reference', name: 'drive-sign', component: view, props: ({ params }) => ({ reference: params.reference, role: 'staff', driverStop: params.place }), meta: { depth: 2 } },
  { path: 'stops/:place/deliver/:reference', name: 'drive-deliver', component: view, props: ({ params }) => ({ reference: params.reference, role: 'staff', mark: true, driverStop: params.place }), meta: { depth: 2 } },
]
