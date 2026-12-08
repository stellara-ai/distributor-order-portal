import { eventChannels, orderEvents } from '@core/events'
import { api } from '@/shared/api/client'
import { onRowsChanged } from '@/shared/api/live'
import { callUseCase } from '@/shared/api/useCase'
import * as z from 'zod'

import { LIST_SIZE, pathOf } from '../model'
import { deviceAlerts, turnOffAlerts, turnOnAlerts } from './deviceAlerts'
import type { NotificationsSource } from './source'

const rows = z.array(
  z.object({
    id: z.string(),
    payload: z.object({ title: z.string().catch(''), body: z.string().catch(''), place: z.string().optional().catch(undefined), link: z.string().optional().catch(undefined) }),
    created_at: z.string(),
    read_at: z.string().nullable(),
  }),
)

const smsConsent = z.object({ phone: z.string().optional(), orders: z.boolean(), marketing: z.boolean(), business: z.string(), answered: z.boolean() }).transform(({ phone, ...rest }) => ({ phone, ...rest }))

const channel = z.enum(eventChannels)
const myEvents = z.object({
  events: z.array(z.object({ event: z.enum(orderEvents), goesToYou: z.boolean(), channels: z.array(z.object({ channel, allowed: z.boolean(), on: z.boolean(), own: z.boolean().optional() })), soon: z.array(channel).optional() })),
  sendable: z.array(channel),
  othersOrders: z.object({ on: z.boolean() }).optional(),
})

/** Reads through row-level security, which shows each person only their own; marks read through the use case. */
export function createSupabaseNotifications(): NotificationsSource {
  return {
    key: 'supabase',
    async list() {
      const { data, error } = await api().from('notifications').select('id, payload, created_at, read_at').eq('channel', 'in_app').order('created_at', { ascending: false }).limit(LIST_SIZE)
      if (error) throw new Error(`Reading the notifications failed: ${error.code}`)
      return rows.parse(data).map(({ id, payload, created_at: createdAt, read_at: readAt }) => {
        const to = pathOf(payload.link)
        return { id, title: payload.title, body: payload.body, ...(payload.place ? { place: payload.place } : {}), ...(to ? { to } : {}), createdAt, read: readAt !== null }
      })
    },
    async countUnread() {
      const { count, error } = await api().from('notifications').select('id', { count: 'exact', head: true }).eq('channel', 'in_app').is('read_at', null)
      if (error) throw new Error(`Counting the notifications failed: ${error.code}`)
      return count ?? 0
    },
    async markRead(which) {
      await callUseCase('notifications', 'markRead', which === 'all' ? { all: true } : { ids: which })
    },
    myEvents: async () => myEvents.parse(await callUseCase('notifications', 'myEvents', {})),
    setMyEvent: async (choice) => myEvents.parse(await callUseCase('notifications', 'setMyEvent', choice)),
    setMyOthersOrders: async (on) => myEvents.parse(await callUseCase('notifications', 'setMyOthersOrders', { on })),
    async mySmsConsent() {
      return smsConsent.parse(await callUseCase('notifications', 'mySmsConsent', {}))
    },
    async setMySmsConsent(change) {
      return smsConsent.parse(await callUseCase('notifications', 'setMySmsConsent', change))
    },
    deviceAlerts,
    turnOnAlerts,
    turnOffAlerts,
    alertDevices: async () => z.object({ devices: z.number() }).parse(await callUseCase('notifications', 'myAlertDevices', {})).devices,
    listen: (changed) => onRowsChanged('notifications', changed, 'INSERT'),
  }
}

/** Keeps the signed-in person's language on their account, so their notifications and emails are written in it. */
export async function saveMyLanguage(language: 'en' | 'es'): Promise<void> {
  await callUseCase('notifications', 'setMyLanguage', { language })
}
