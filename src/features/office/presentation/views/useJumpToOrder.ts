import { ref } from 'vue'
import { useRouter } from 'vue-router'

import type { IsoDate } from '@core/ordering'
import { type OrderSearch, type Suggestion, queryOf, suggestionsFor, withSuggestion } from '@core/orderSearch'

import { useOrdersByNumber } from '../../data/queries'

const plain: OrderSearch = { statuses: [], sort: 'delivery', descending: true }

/**
 * The Action Center's search (owner, 2026-12-07): a number that names one order exactly, as its
 * order number or its invoice's, opens that order; anything else opens All with what was typed.
 */
export function useJumpToOrder(today: () => IsoDate | undefined) {
  const router = useRouter()
  const finding = useOrdersByNumber()
  const failed = ref(false)

  /** Resolves once the screen has moved; false when nothing was typed or the search failed. */
  async function jump(typed: string): Promise<boolean> {
    const text = typed.trim()
    const day = today()
    if (!text || !day) return false
    failed.value = false
    const exact = suggestionsFor(text, { clients: [], locations: [] }).filter((suggestion) => suggestion.kind === 'order' || suggestion.kind === 'invoice')
    try {
      const references = exact.length > 0 ? await finding.mutateAsync({ searches: exact.map((suggestion) => withSuggestion(plain, suggestion)), today: day }) : []
      if (references.length === 1) await router.push({ name: 'office-order', params: { reference: references[0] } })
      else await router.push({ name: 'office-all', query: { view: 'all', ...queryOf({ ...plain, words: text }) } })
      return true
    } catch {
      failed.value = true
      return false
    }
  }

  /**
   * One meaning picked from the search drawer. An order or an invoice that names one order opens
   * it; otherwise the number is tried both ways, as typed. Words open All with them.
   */
  async function jumpTo(picked: Suggestion): Promise<boolean> {
    const day = today()
    if (!day) return false
    if (picked.kind !== 'order' && picked.kind !== 'invoice') {
      await router.push({ name: 'office-all', query: { view: 'all', ...queryOf(withSuggestion(plain, picked)) } })
      return true
    }
    failed.value = false
    try {
      const references = await finding.mutateAsync({ searches: [withSuggestion(plain, picked)], today: day })
      if (references.length === 1) {
        await router.push({ name: 'office-order', params: { reference: references[0] } })
        return true
      }
    } catch {
      failed.value = true
      return false
    }
    return jump(picked.number)
  }

  return { jump, jumpTo, busy: finding.isPending, failed }
}
