import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { onScopeDispose, type Ref } from 'vue'

import type { AppNotification } from '../model'
import { useNotificationsSource } from './source'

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
