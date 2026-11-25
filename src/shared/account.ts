import { inject, type InjectionKey, type Ref } from 'vue'

/** The person signed in on this device, as the screens that let them leave need it. */
export interface Account {
  email: Readonly<Ref<string | undefined>>
  /** Orders kept on this device that the office does not have. Signing out erases them. */
  unsent: Readonly<Ref<number>>
  signOut(): Promise<void>
}

export const accountKey: InjectionKey<Account> = Symbol('account')

/** Undefined where nobody signs in, as in the demo. Call in setup. */
export function useAccount(): Account | undefined {
  return inject(accountKey, undefined)
}
