/** A person's own notifications: marking them read, choosing which reach them on which channel, and their language. */
import { createNotificationStore } from '../_shared/adapters/notificationStore.ts'
import { serveUseCases } from '../_shared/server.ts'
import { markRead, myChoices, setChoice, setMyLanguage } from '../_shared/use-cases/notifications.ts'

serveUseCases('notifications', {
  markRead: (caller, input) => markRead(createNotificationStore(caller), input),
  myChoices: (caller) => myChoices(createNotificationStore(caller)),
  setChoice: (caller, input) => setChoice(createNotificationStore(caller), input),
  setMyLanguage: (caller, input) => setMyLanguage(createNotificationStore(caller), input),
})
