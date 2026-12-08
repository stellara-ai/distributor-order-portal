/** A person's own notifications: marking them read, choosing which reach them on which channel, their language, and agreeing to text messages. */
import { createNotificationStore } from '../_shared/adapters/notificationStore.ts'
import { createPushDeviceStore } from '../_shared/adapters/pushStore.ts'
import { createMyConsentStore } from '../_shared/adapters/smsConsentStore.ts'
import { serveUseCases } from '../_shared/server.ts'
import { markRead, myChoices, myEvents, setChoice, setMyEvent, setMyLanguage } from '../_shared/use-cases/notifications.ts'
import { addPushDevice, myAlertDevices, pushKey, removePushDevice } from '../_shared/use-cases/pushDevices.ts'
import { mySmsConsent, setMySmsConsent } from '../_shared/use-cases/smsConsent.ts'

serveUseCases('notifications', {
  markRead: (caller, input) => markRead(createNotificationStore(caller), input),
  myChoices: (caller) => myChoices(createNotificationStore(caller)),
  setChoice: (caller, input) => setChoice(createNotificationStore(caller), input),
  myEvents: (caller) => myEvents(createNotificationStore(caller)),
  setMyEvent: (caller, input) => setMyEvent(createNotificationStore(caller), input),
  setMyLanguage: (caller, input) => setMyLanguage(createNotificationStore(caller), input),
  mySmsConsent: (caller) => mySmsConsent(createMyConsentStore(caller)),
  setMySmsConsent: (caller, input) => setMySmsConsent(createMyConsentStore(caller), input),
  pushKey: async () => pushKey(Deno.env.get('PUSH_PUBLIC_KEY')),
  addPushDevice: (caller, input) => addPushDevice(createPushDeviceStore(caller), input),
  removePushDevice: (caller, input) => removePushDevice(createPushDeviceStore(caller), input),
  myAlertDevices: (caller) => myAlertDevices(createPushDeviceStore(caller)),
})
