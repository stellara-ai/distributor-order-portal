import { type Component, inject, type InjectionKey } from 'vue'

/**
 * The person's own notification switches, shown in Preferences. The app gives it (the
 * notifications feature's own view), so Preferences can show it without knowing that feature.
 */
export const notificationChoicesKey: InjectionKey<Component> = Symbol('notification-choices')

export function useNotificationChoices(): Component | undefined {
  return inject(notificationChoicesKey, undefined)
}

/**
 * The one-time question on a customer's first screen: may the business text them about their
 * orders. The app gives it (the notifications feature's own view), as it does the switches.
 */
export const smsWelcomeKey: InjectionKey<Component> = Symbol('sms-welcome')

export function useSmsWelcome(): Component | undefined {
  return inject(smsWelcomeKey, undefined)
}
