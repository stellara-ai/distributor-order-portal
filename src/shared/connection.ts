import { getCurrentScope, inject, type InjectionKey, onScopeDispose, ref, type Ref } from 'vue'

/** Whether this device can reach the business right now. */
export const connectionKey: InjectionKey<Readonly<Ref<boolean>>> = Symbol('connection')

/** Follows the browser's online and offline events, for as long as the calling scope lives. */
export function browserConnection(): Readonly<Ref<boolean>> {
  const online = ref(globalThis.navigator?.onLine ?? true)
  const update = () => (online.value = globalThis.navigator.onLine)
  globalThis.addEventListener?.('online', update)
  globalThis.addEventListener?.('offline', update)
  if (getCurrentScope()) {
    onScopeDispose(() => {
      globalThis.removeEventListener?.('online', update)
      globalThis.removeEventListener?.('offline', update)
    })
  }
  return online
}

/** The connection provided above this screen, or the browser's own. Call in setup. */
export function useConnection(): Readonly<Ref<boolean>> {
  return inject(connectionKey, undefined) ?? browserConnection()
}
