import { computed, ref, watch } from 'vue'

import type { OfficeOrder } from '../../model'

/**
 * A list as the person works through it: an order that leaves it while they are on the screen (just
 * invoiced, moved to another day, canceled) keeps its place until they leave, so what they just did
 * stays where they did it and nothing slides in under their finger (owner, 2026-12-03). Orders that
 * join it take their place as they come. Starts afresh when `fresh` changes: another view, sort or search.
 */
export function useHeldOrders(list: () => readonly OfficeOrder[], all: () => readonly OfficeOrder[], fresh: () => string = () => '') {
  const held = ref<string[]>([])
  let heldFor: string | undefined
  watch(
    () => [fresh(), list().map((order) => order.reference)] as const,
    ([key, references]) => {
      if (key !== heldFor) {
        heldFor = key
        held.value = [...references]
        return
      }
      const next = [...references]
      held.value.forEach((reference, at) => {
        if (!next.includes(reference)) next.splice(Math.min(at, next.length), 0, reference)
      })
      held.value = next
    },
    { immediate: true },
  )
  const byReference = computed(() => new Map(all().map((order) => [order.reference, order])))
  return computed(() => held.value.flatMap((reference) => byReference.value.get(reference) ?? []))
}
