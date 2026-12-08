import { computed, type ComputedRef, inject, type InjectionKey, provide } from 'vue'

/**
 * The business's name, for a screen to say in place of a person the reader may not see (owner,
 * 2026-12-07: a step whose Show who is off names the business). The customer's frame provides it.
 */
const businessNameKey: InjectionKey<ComputedRef<string | undefined>> = Symbol('business-name')

export function provideBusinessName(name: () => string | undefined): void {
  provide(businessNameKey, computed(name))
}

export function useBusinessName(): ComputedRef<string | undefined> {
  return inject(businessNameKey, computed(() => undefined))
}
