import { type Component, inject, type InjectionKey } from 'vue'

/**
 * The person's own notification switches, shown in Preferences. The app gives it (the
 * notifications feature's own view), so Preferences can show it without knowing that feature.
 */
export const notificationChoicesKey: InjectionKey<Component> = Symbol('notification-choices')

export function useNotificationChoices(): Component | undefined {
  return inject(notificationChoicesKey, undefined)
}
