import { computed, ref } from 'vue'

import { useFetchClientBalance } from '../../data/queries'
import type { StatementFor } from '../components/statements/StatementForSheet.vue'
import { usePrepareStatement } from './usePrepareStatement'

/**
 * Prepare statement for a client: at once when it owes at one location or none, else it asks
 * first, all of its locations or one (owner, 2026-12-07), in the sheet the screen gives.
 */
export function usePrepareFor(sheet: () => { open: () => void; close: () => void } | null | undefined) {
  const preparing = usePrepareStatement()
  const balanceOf = useFetchClientBalance()
  const clientId = ref<string>()
  const target = ref<StatementFor>()
  const busy = ref<string>()
  const reading = ref(false)

  /** Gives `asked` when the sheet opened to ask, else whether the statement was prepared and opened. */
  async function start(id: string, clientName: string): Promise<'asked' | boolean> {
    preparing.clear()
    reading.value = true
    const balance = await balanceOf(id).catch(() => undefined)
    reading.value = false
    const places = (balance?.locations ?? []).filter((place) => place.owedCents > 0).map(({ locationId, locationName, owedCents }) => ({ locationId, locationName, owedCents }))
    if (!balance || places.length < 2) return preparing.prepare(id)
    clientId.value = id
    target.value = { clientName, owedCents: balance.owedCents, places: places.sort((a, b) => a.locationName.localeCompare(b.locationName)) }
    sheet()?.open()
    return 'asked'
  }

  /** The whole client, or one location; the sheet closes once the statement opens. */
  async function choose(locationId?: string) {
    if (!clientId.value || busy.value) return
    busy.value = locationId ?? 'all'
    const done = await preparing.prepare(clientId.value, locationId ? { locationId } : {})
    busy.value = undefined
    if (done) sheet()?.close()
  }

  /** The sheet closed: nothing is being asked. */
  const closed = () => ((target.value = undefined), (clientId.value = undefined))

  return { start, choose, closed, target, busy, said: preparing.said, clear: preparing.clear, working: computed(() => reading.value || preparing.busy.value) }
}
