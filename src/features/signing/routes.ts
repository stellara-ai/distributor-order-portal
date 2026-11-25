import type { RouteRecordRaw } from 'vue-router'

const view = () => import('./presentation/views/SignView.vue')

/** Beside the office's orders: the business's own device, handed over at the door. */
export const officeSigning: RouteRecordRaw = { path: 'orders/:reference/sign', name: 'office-sign', component: view, props: ({ params }) => ({ reference: params.reference, role: 'staff' }) }

/** Beside the chef's orders: the client's own phone or computer. */
export const clientSigning: RouteRecordRaw = { path: 'sign/:reference', name: 'order-sign', component: view, props: ({ params }) => ({ reference: params.reference, role: 'client' }) }
