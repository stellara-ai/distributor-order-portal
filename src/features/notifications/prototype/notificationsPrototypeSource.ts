import { type EventChoice, personEvents } from '@core/events'
import type { Role } from '@core/notifications'

import type { NotificationsSource } from '../data/source'
import type { AppNotification, DeviceAlerts, SmsConsent } from '../model'

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()

/** Whose screen the demo is showing: the office's, a driver's, or a chef's. */
function demoRole(): Role {
  const path = globalThis.location?.pathname ?? ''
  if (path.startsWith('/office')) return 'admin'
  return path.startsWith('/drive') ? 'driver' : 'client'
}

/** Invented notifications for the demo, kept in memory: no real business, person or order. */
export function createNotificationsPrototypeSource(): NotificationsSource {
  let eventChoices: EventChoice[] = []
  /** The demo customer's location tells whoever ordered, so "Orders others place" is offered. */
  let othersOrders = false
  let alerts: DeviceAlerts = 'off'
  /** The demo's person under the app's starting values: a customer, the office or a driver. */
  const mine = () => {
    const role = demoRole()
    const side = role === 'client' ? 'customers' : 'team'
    const events = personEvents(side, role === 'driver' ? 'drivers' : role === 'client' ? undefined : 'office', [[{ level: 'business', values: [] }]], eventChoices)
    return { events, sendable: ['in_app' as const, 'email' as const, 'push' as const], ...(role === 'client' ? { othersOrders: { on: othersOrders } } : {}) }
  }
  // A customer's own notices, in the screen's language as a real customer's would be.
  const spanish = (globalThis.document?.documentElement.lang ?? '').startsWith('es')
  const customer: AppNotification[] = spanish
    ? [
        { id: 'c1', place: 'Main kitchen', title: 'Pedido 1050 confirmado', body: 'La oficina confirmó su pedido 1050 para mañana.', to: '/order/history?order=1050', createdAt: minutesAgo(5), read: false },
        { id: 'c2', place: 'Staff cafeteria', title: 'Pedido 1048: entrega cambiada', body: 'La entrega del pedido 1048 pasó al jueves.', to: '/order/history?order=1048', createdAt: minutesAgo(90), read: false },
        { id: 'c3', title: 'Pedido 1041 entregado', body: 'Su pedido 1041 fue entregado y firmado.', to: '/order/history?order=1041', createdAt: minutesAgo(26 * 60), read: true },
      ]
    : [
        { id: 'c1', place: 'Main kitchen', title: 'Order 1050 confirmed', body: 'The office confirmed your order 1050 for tomorrow.', to: '/order/history?order=1050', createdAt: minutesAgo(5), read: false },
        { id: 'c2', place: 'Staff cafeteria', title: 'Order 1048: delivery moved', body: 'Order 1048 now arrives on Thursday.', to: '/order/history?order=1048', createdAt: minutesAgo(90), read: false },
        { id: 'c3', title: 'Order 1041 delivered', body: 'Your order 1041 was delivered and signed for.', to: '/order/history?order=1041', createdAt: minutesAgo(26 * 60), read: true },
      ]
  let notifications: AppNotification[] =
    demoRole() === 'client'
      ? customer
      : demoRole() === 'driver'
      ? [
          { id: 'd1', title: 'New order 1052 for tomorrow', body: 'Sample Kitchen, tomorrow:\n6 Case · Roma tomatoes\n2 Sack · Yellow onions\nNote: Back door', to: '/drive', createdAt: minutesAgo(6), read: false },
          { id: 'd2', title: 'Order 1048 changed', body: 'Corner Café, today. Now:\n4 Case · Lemons\n1 Case · Cilantro', to: '/drive', createdAt: minutesAgo(52), read: true },
        ]
      : [
          { id: 'p1', title: 'New order 1042', body: 'Sample Kitchen sent order 1042 for tomorrow.', to: '/office/orders/1042', createdAt: minutesAgo(4), read: false },
          { id: 'p2', title: 'Cancel asked: order 1039', body: 'Corner Café asked to cancel order 1039.', to: '/office/orders/1039', createdAt: minutesAgo(38), read: false },
          { id: 'p3', title: 'Order 1035 signed', body: 'Sample Kitchen signed for order 1035.', createdAt: minutesAgo(26 * 60), read: true },
        ]
  let sms: SmsConsent = { phone: '+13055550100', orders: false, marketing: false, business: 'Sample Distributor', answered: false }
  return {
    key: 'prototype',
    list: async () => notifications,
    countUnread: async () => notifications.filter((notification) => !notification.read).length,
    async markRead(which) {
      notifications = notifications.map((notification) => (which === 'all' || which.includes(notification.id) ? { ...notification, read: true } : notification))
    },
    myEvents: async () => mine(),
    async setMyEvent({ event, channel, on }) {
      eventChoices = [...eventChoices.filter((choice) => !(choice.event === event && choice.channel === channel)), ...(on === null ? [] : [{ event, channel, on }])]
      return mine()
    },
    async setMyOthersOrders(on) {
      othersOrders = on
      return mine()
    },
    mySmsConsent: async () => ({ ...sms }),
    async setMySmsConsent({ phone, kind, granted }) {
      sms = { ...(sms.phone === phone ? sms : { ...sms, orders: false, marketing: false }), phone, [kind]: granted, answered: true }
      return { ...sms }
    },
    // The demo never asks the browser: alerts switch on and off in memory.
    deviceAlerts: async () => alerts,
    turnOnAlerts: async () => (alerts = 'on'),
    turnOffAlerts: async () => (alerts = 'off'),
    alertDevices: async () => (alerts === 'on' ? 1 : 0),
    listen: () => () => undefined,
  }
}
