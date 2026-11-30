import { RefusedError } from '@core/orderInput'
import { planPrices, type PriceListDetail, type PriceListSummary } from '@core/priceLists'
import type { ProductRecord } from '@core/products'

import type { ClientDetail } from '../model/clients'

interface Kept {
  id: string
  name: string
  prices: Record<string, number>
}

/**
 * The demo's price lists for Negocio, Precios: one list, the default, priced from the demo
 * catalog, which every demo client orders at. Changes stay in this tab and do not reach the
 * ordering screens. What the use cases do: names unique, a list in use kept, a spreadsheet all or
 * nothing, a client always on a list.
 */
export function createPrototypePrices(start: Record<string, number>, products: () => ProductRecord[], clients: () => ClientDetail[]) {
  const lists: Kept[] = [{ id: crypto.randomUUID(), name: 'Lista general', prices: { ...start } }]
  let defaultId = lists[0]?.id ?? ''
  const clientList = new Map<string, string>()
  const locationList = new Map<string, string>()
  const listOfClient = (clientId: string) => clientList.get(clientId) ?? defaultId

  const find = (id: string) => {
    const found = lists.find((list) => list.id === id)
    if (!found) throw new RefusedError('not_allowed')
    return found
  }
  const detail = (list: Kept): PriceListDetail => ({ id: list.id, name: list.name, isDefault: list.id === defaultId, prices: { ...list.prices } })

  return {
    listOfClient,
    listOfLocation: (locationId: string) => locationList.get(locationId) ?? null,
    summaries(): PriceListSummary[] {
      return lists.map((list) => ({
        id: list.id,
        name: list.name,
        isDefault: list.id === defaultId,
        priced: Object.keys(list.prices).length,
        clients: clients().filter((entry) => listOfClient(entry.client.id) === list.id).map((entry) => ({ id: entry.client.id, name: entry.client.name })),
        locations: clients().flatMap((entry) => entry.locations.filter((location) => locationList.get(location.id) === list.id).map((location) => ({ id: location.id, name: location.name, clientName: entry.client.name }))),
      }))
    },
    detail: (id: string) => detail(find(id)),
    save(list: { id?: string; name: string; copyFrom?: string; isDefault: boolean }): string {
      if (lists.some((item) => item.id !== list.id && item.name.toLowerCase() === list.name.trim().toLowerCase())) throw new RefusedError('invalid', 'name_taken')
      let saved: Kept
      if (list.id) {
        saved = find(list.id)
        saved.name = list.name.trim()
      } else {
        saved = { id: crypto.randomUUID(), name: list.name.trim(), prices: list.copyFrom ? { ...find(list.copyFrom).prices } : {} }
        lists.push(saved)
      }
      if (list.isDefault) defaultId = saved.id
      return saved.id
    },
    remove(id: string) {
      const used = id === defaultId || clients().some((entry) => listOfClient(entry.client.id) === id) || [...locationList.values()].includes(id)
      if (used) throw new RefusedError('in_use')
      lists.splice(lists.indexOf(find(id)), 1)
    },
    setPrices(listId: string, changes: { productId: string; price: number | null }[]) {
      const list = find(listId)
      for (const change of changes) {
        if (change.price === null) delete list.prices[change.productId]
        else list.prices[change.productId] = change.price
      }
    },
    importTable(listId: string, table: string[][]) {
      const plan = planPrices(products(), detail(find(listId)), table)
      if (plan.problems.length > 0 || plan.counts.error > 0) throw new RefusedError('invalid', 'import_problems')
      this.setPrices(listId, plan.changes)
      return { set: plan.counts.set, removed: plan.counts.remove, same: plan.counts.same }
    },
    assign(target: { clientId: string } | { locationId: string }, listId: string | null) {
      if (listId) find(listId)
      if ('clientId' in target) {
        if (!listId) throw new RefusedError('invalid')
        clientList.set(target.clientId, listId)
      } else if (listId) locationList.set(target.locationId, listId)
      else locationList.delete(target.locationId)
    },
  }
}
