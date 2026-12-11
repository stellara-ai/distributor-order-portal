import { computed, type InjectionKey, onScopeDispose, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { Thousandths } from '@core/money'

import type { AppLocale } from '@/shared/i18n'
import { displayCase } from '@/shared/productName'
import type { LocalizedText, OfficeRequest } from '../../model'
import type { useOrder } from './useOrder'

/** How long Undo stays after a line is taken out with one tap. */
export const UNDO_MS = 6000

type Removed =
  | { kind: 'product'; productId: string; quantity: Thousandths; name: LocalizedText }
  | { kind: 'request'; request: OfficeRequest; at: number }
  | { kind: 'order'; quantities: Record<string, Thousandths>; favorite?: string; name: string }

/**
 * Takes a product or a request out of the order in hand with one tap, or replaces its products with a
 * favorite's, and keeps what was there for a few seconds so Undo can put it back exactly as it was.
 * No question first: Undo is the safety.
 */
export function useRemoveLine(order: ReturnType<typeof useOrder>) {
  const { t, locale } = useI18n()
  const last = ref<Removed>()
  let timer: ReturnType<typeof setTimeout> | undefined

  function forget() {
    clearTimeout(timer)
    last.value = undefined
  }

  function remove(id: string) {
    const key = order.draftKey.value
    if (!key) return
    const line = order.lines.value.find(({ product }) => product.id === id)
    const at = order.requests.value.findIndex((request) => request.id === id)
    if (line) {
      last.value = { kind: 'product', productId: id, quantity: line.quantity, name: line.product.name }
      order.setQuantity(id, 0)
    } else if (at >= 0) {
      const request = order.requests.value[at] as OfficeRequest
      last.value = { kind: 'request', request: { ...request }, at }
      order.drafts.removeRequest(key, id)
    } else return
    hold()
  }

  function hold() {
    clearTimeout(timer)
    timer = setTimeout(forget, UNDO_MS)
  }

  /** The order's products become a favorite's (owner, 2026-12-11): Undo brings back the ones it had, if any. */
  function replace(quantities: Record<string, Thousandths>, favoriteId: string, name: string) {
    const key = order.draftKey.value
    if (!key) return
    const before = order.draft.value
    const had = Object.fromEntries(Object.entries(before?.quantities ?? {}).filter(([, quantity]) => quantity > 0))
    // Moving from favorite to favorite, Undo still brings back the order from before the first.
    const earlier = last.value?.kind === 'order' ? last.value : undefined
    order.drafts.replaceQuantities(key, quantities, favoriteId)
    if (earlier) {
      last.value = { ...earlier, name }
      return hold()
    }
    if (Object.keys(had).length === 0) return forget()
    last.value = { kind: 'order', quantities: had, ...(before?.favorite ? { favorite: before.favorite } : {}), name }
    hold()
  }

  function undo() {
    const removed = last.value
    const key = order.draftKey.value
    if (!removed || !key) return
    if (removed.kind === 'product') order.setQuantity(removed.productId, removed.quantity)
    else if (removed.kind === 'order') order.drafts.replaceQuantities(key, removed.quantities, removed.favorite)
    else order.drafts.restoreRequest(key, removed.request, removed.at)
    forget()
  }

  onScopeDispose(() => clearTimeout(timer))

  /** What was taken out, by its name, while Undo can still put it back. */
  const removedName = computed(() => {
    const removed = last.value
    if (!removed) return undefined
    if (removed.kind === 'order') return removed.name
    return removed.kind === 'product' ? displayCase(removed.name[locale.value as AppLocale]) : removed.request.text
  })
  /** What the Undo notice says. */
  const notice = computed(() => {
    const name = removedName.value
    if (name === undefined) return undefined
    return last.value?.kind === 'order' ? t('favorites.replaced', { name }) : t('order.remove.done', { name })
  })

  return { remove, replace, undo, removedName, notice }
}

/** The order's Undo, given by the ordering frame to what is shown inside it. */
export const orderUndoKey: InjectionKey<ReturnType<typeof useRemoveLine>> = Symbol('orderUndo')
