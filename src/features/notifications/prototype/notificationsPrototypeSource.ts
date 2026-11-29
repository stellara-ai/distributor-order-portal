import { type Channel, choicesFor, type NotificationEvent, type Preference, type Role } from '@core/notifications'

import type { NotificationsSource } from '../data/source'
import type { AppNotification } from '../model'

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()

/** Whose screen the demo is showing: the office's, a driver's, or a chef's. */
function demoRole(): Role {
  const path = globalThis.location?.pathname ?? ''
  if (path.startsWith('/office')) return 'admin'
  return path.startsWith('/drive') ? 'driver' : 'client'
}

/** Invented notifications for the demo, kept in memory: no real business, person or order. */
export function createNotificationsPrototypeSource(): NotificationsSource {
  let preferences: Preference[] = []
  const choices = () => {
    const person = { membershipId: 'demo', role: demoRole() }
    return choicesFor(person, [{ id: 'demo-location', seesChanges: true }], [], [], preferences)
  }
  let notifications: AppNotification[] =
    demoRole() === 'driver'
      ? [
          { id: 'd1', title: 'New order 1052 for tomorrow', body: 'Sample Kitchen, tomorrow:\n6 Case · Roma tomatoes\n2 Sack · Yellow onions\nNote: Back door', to: '/drive', createdAt: minutesAgo(6), read: false },
          { id: 'd2', title: 'Order 1048 changed', body: 'Corner Café, today. Now:\n4 Case · Lemons\n1 Case · Cilantro', to: '/drive', createdAt: minutesAgo(52), read: true },
        ]
      : [
          { id: 'p1', title: 'New order 1042', body: 'Sample Kitchen sent order 1042 for tomorrow.', to: '/office/orders/1042', createdAt: minutesAgo(4), read: false },
          { id: 'p2', title: 'Cancel asked: order 1039', body: 'Corner Café asked to cancel order 1039.', to: '/office/orders/1039', createdAt: minutesAgo(38), read: false },
          { id: 'p3', title: 'Order 1035 signed', body: 'Sample Kitchen signed for order 1035.', createdAt: minutesAgo(26 * 60), read: true },
        ]
  return {
    key: 'prototype',
    list: async () => notifications,
    countUnread: async () => notifications.filter((notification) => !notification.read).length,
    async markRead(which) {
      notifications = notifications.map((notification) => (which === 'all' || which.includes(notification.id) ? { ...notification, read: true } : notification))
    },
    myChoices: async () => choices(),
    async setChoice({ event, channel, enabled }) {
      const shown = choices().find((choice) => choice.event === event && choice.channel === channel)
      if (!shown || shown.locked) throw new Error('This switch cannot be changed.')
      preferences = [...preferences.filter((row) => !(row.event === event && row.channel === channel)), { membershipId: 'demo', event: event as NotificationEvent, channel: channel as Channel, enabled }]
      return choices()
    },
    listen: () => () => undefined,
  }
}
