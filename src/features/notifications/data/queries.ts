import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { onScopeDispose, type Ref } from 'vue'

import { readBusinessFront } from '@/shared/api/businessFront'
import { type OptIn, sendOptIn } from '@/shared/api/smsOptIn'

import type { EventChannel, OrderEvent } from '@core/events'

import type { AppNotification, SmsConsentChange } from '../model'
import { type MyEvents, useNotificationsSource } from './source'

const root = 'notifications'

/**
 * The live doorbell: a new notification refreshes the count, and the list when it is open. The
 * queries' own timer and a return to the app are the safety net when the line drops.
 */
export function useLiveNotifications() {
  const source = useNotificationsSource()
  const queryClient = useQueryClient()
  const stop = source.listen(() => void queryClient.invalidateQueries({ queryKey: [root, source.key] }))
  onScopeDispose(stop)
}

/** Kept for the bell's badge; checked again every two minutes, in case the live line dropped. */
export function useUnreadCountQuery() {
  const source = useNotificationsSource()
  return useQuery({ queryKey: [root, source.key, 'unread'], queryFn: () => source.countUnread(), refetchInterval: 120_000 })
}

/** Read only while the list is open. */
export function useNotificationsQuery(open: Ref<boolean>) {
  const source = useNotificationsSource()
  return useQuery({ queryKey: [root, source.key, 'list'], queryFn: () => source.list(), enabled: open, refetchInterval: 120_000 })
}

/** Marked at once on the screen; the server's answer settles it. */
export function useMarkRead() {
  const source = useNotificationsSource()
  const queryClient = useQueryClient()
  const key = (part: string) => [root, source.key, part]
  return useMutation({
    mutationFn: (which: string[] | 'all') => source.markRead(which),
    onMutate: async (which) => {
      await queryClient.cancelQueries({ queryKey: [root, source.key] })
      const marked = (notification: AppNotification) => which === 'all' || which.includes(notification.id)
      const list = queryClient.getQueryData<AppNotification[]>(key('list'))
      const newlyRead = list?.filter((notification) => !notification.read && marked(notification)).length ?? 0
      queryClient.setQueryData<AppNotification[]>(key('list'), list?.map((notification) => (marked(notification) ? { ...notification, read: true } : notification)))
      queryClient.setQueryData<number>(key('unread'), (count) => (which === 'all' ? 0 : Math.max(0, (count ?? 0) - newlyRead)))
    },
    onError: (error) => console.error('Marking notifications read failed', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [root, source.key] }),
  })
}

/** The events the person may hear of and how, read when Preferences opens. */
export function useMyEventsQuery() {
  const source = useNotificationsSource()
  return useQuery({ queryKey: [root, source.key, 'events'], queryFn: () => source.myEvents() })
}

/** A chip flips at once on the screen; the server's answer settles it, and a refusal puts it back. */
export function useSetMyEvent() {
  const source = useNotificationsSource()
  const queryClient = useQueryClient()
  const key = [root, source.key, 'events']
  return useMutation({
    mutationFn: (choice: { event: OrderEvent; channel: EventChannel; on: boolean | null }) => source.setMyEvent(choice),
    onMutate: async (choice) => {
      await queryClient.cancelQueries({ queryKey: key })
      const before = queryClient.getQueryData<MyEvents>(key)
      if (before && choice.on !== null) {
        const on = choice.on
        queryClient.setQueryData<MyEvents>(key, {
          ...before,
          events: before.events.map((row) => (row.event === choice.event ? { ...row, channels: row.channels.map((item) => (item.channel === choice.channel ? { ...item, on, own: on } : item)) } : row)),
        })
      }
      return { before }
    },
    onError: (error, _choice, context) => {
      console.error('Saving a notification choice failed', error)
      queryClient.setQueryData(key, context?.before)
    },
    onSuccess: (mine) => queryClient.setQueryData(key, mine),
  })
}

/** "Orders others place" flips at once on the screen; the server's answer settles it, and a refusal puts it back. */
export function useSetMyOthersOrders() {
  const source = useNotificationsSource()
  const queryClient = useQueryClient()
  const key = [root, source.key, 'events']
  return useMutation({
    mutationFn: (on: boolean) => source.setMyOthersOrders(on),
    onMutate: async (on) => {
      await queryClient.cancelQueries({ queryKey: key })
      const before = queryClient.getQueryData<MyEvents>(key)
      if (before?.othersOrders) queryClient.setQueryData<MyEvents>(key, { ...before, othersOrders: { on } })
      return { before }
    },
    onError: (error, _on, context) => {
      console.error('Saving "Orders others place" failed', error)
      queryClient.setQueryData(key, context?.before)
    },
    onSuccess: (mine) => queryClient.setQueryData(key, mine),
  })
}

/** App alerts on this device: read when Preferences opens. */
export function useDeviceAlertsQuery() {
  const source = useNotificationsSource()
  return useQuery({ queryKey: [root, source.key, 'device-alerts'], queryFn: () => source.deviceAlerts(), staleTime: 0 })
}

/** Turns app alerts on or off for this device; kept once the browser and the server have it. */
export function useSetDeviceAlerts() {
  const source = useNotificationsSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (on: boolean) => (on ? source.turnOnAlerts() : source.turnOffAlerts()),
    onSuccess: async (state) => {
      queryClient.setQueryData([root, source.key, 'device-alerts'], state)
      await queryClient.invalidateQueries({ queryKey: [root, source.key, 'alert-devices'] })
    },
  })
}

/** How many of the person's devices have alerts on: none, and the Alerts choices reach nothing. */
export function useAlertDevicesQuery() {
  const source = useNotificationsSource()
  return useQuery({ queryKey: [root, source.key, 'alert-devices'], queryFn: () => source.alertDevices(), staleTime: 0 })
}

/** The person's agreement to text messages, read when Preferences opens. */
export function useSmsConsentQuery() {
  const source = useNotificationsSource()
  return useQuery({ queryKey: [root, source.key, 'sms-consent'], queryFn: () => source.mySmsConsent() })
}

/** Kept only once the server has it: what was agreed to is never shown before it is so. */
export function useSetSmsConsent() {
  const source = useNotificationsSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (change: SmsConsentChange) => source.setMySmsConsent(change),
    onSuccess: (consent) => queryClient.setQueryData([root, source.key, 'sms-consent'], consent),
  })
}

/** The business whose address the public opt-in page is opened at; read once per visit. */
export function useOptInBusinessQuery() {
  return useQuery({ queryKey: [root, 'business-front', location.host], queryFn: () => readBusinessFront(location.host), staleTime: Infinity, retry: 1 })
}

/** Sends the public opt-in page's ticked boxes. */
export function useSendOptIn() {
  return useMutation({ mutationFn: (said: OptIn) => sendOptIn(location.host, said) })
}
