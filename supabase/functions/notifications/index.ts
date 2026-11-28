/** A person's own in-app notifications: marking them read. */
import { createNotificationStore } from '../_shared/adapters/notificationStore.ts'
import { serveUseCases } from '../_shared/server.ts'
import { markRead } from '../_shared/use-cases/notifications.ts'

serveUseCases('notifications', {
  markRead: (caller, input) => markRead(createNotificationStore(caller), input),
})
