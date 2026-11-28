import { type Component, inject, type InjectionKey } from 'vue'

/**
 * The bell that opens the person's notifications. The app gives it (the notifications feature's
 * own view), so every bar can place it without knowing that feature; absent where nobody signs
 * in, as in the demo. Each bar puts it just before the profile.
 */
export const notificationBellKey: InjectionKey<Component> = Symbol('notification-bell')

export function useNotificationBell(): Component | undefined {
  return inject(notificationBellKey, undefined)
}
