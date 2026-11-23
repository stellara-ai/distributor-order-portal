import { defineStore } from 'pinia'
import { onScopeDispose, ref } from 'vue'
import * as z from 'zod'

import { type DeliveryTimeChoice, deliveryPeriods } from '@core/delivery'
import type { Thousandths } from '@core/money'

import { randomId, readStored, writeStored } from '@/shared/deviceStorage'
import type { OfficeRequest } from '../model'

/**
 * The order being prepared, one per location, kept on this device so it survives
 * a closed app or a lost connection. Prices are never stored here: they are read
 * fresh from the business each time the order is shown. The same order may be open
 * in two tabs: each change starts from what is saved, so neither loses the other's.
 */
const draftSchema = z.object({
  quantities: z.record(z.string(), z.number().int().nonnegative()),
  requests: z.array(z.object({ id: z.string(), text: z.string(), quantity: z.number().int().nonnegative() })),
  deliveryDate: z.string().nullable(),
  /** Null is any time. Kept when the day changes. */
  deliveryTime: z
    .discriminatedUnion('kind', [
      z.object({ kind: z.literal('period'), period: z.enum(deliveryPeriods) }),
      z.object({ kind: z.literal('exact'), at: z.string() }),
    ])
    .nullable()
    .default(null),
  note: z.string(),
  submitKey: z.string(),
  /**
   * True from pressing Send until it is known whether the office got it. While true
   * the order is locked, so a retry sends exactly what was sent; it survives a closed app.
   */
  sending: z.boolean().default(false),
})

export type Draft = z.infer<typeof draftSchema>

const storageKey = 'order-portal.drafts.v1'
const storedSchema = z.record(z.string(), draftSchema)

/** How long a send made in another tab is left to that tab, longer than any send takes, before this one asks. */
const OTHER_TAB_MS = 30_000

const unsaved: Draft = { quantities: {}, requests: [], deliveryDate: null, deliveryTime: null, note: '', submitKey: '', sending: false }

function emptyDraft(): Draft {
  return { quantities: {}, requests: [], deliveryDate: null, deliveryTime: null, note: '', submitKey: randomId(), sending: false }
}

export const useDraftStore = defineStore('order-draft', () => {
  const drafts = ref<Record<string, Draft>>(readStored(storageKey, storedSchema) ?? {})
  /** False when this device refused to save the draft (storage full or blocked). */
  const saved = ref(true)

  /** Locations whose send is another tab's to settle. */
  const elsewhere = ref(new Set<string>())

  function setElsewhere(locationId: string, waiting: boolean) {
    const next = new Set(elsewhere.value)
    if (waiting) next.add(locationId)
    else next.delete(locationId)
    elsewhere.value = next
  }

  /** True while another tab's send is in the air: asking about it now could call it lost too early. */
  function sendingElsewhere(locationId: string): boolean {
    return elsewhere.value.has(locationId)
  }

  /** Takes in what another tab saved. Once this device refuses to save, memory is the newer copy and is kept. */
  function refresh() {
    const stored = saved.value ? readStored(storageKey, storedSchema) : undefined
    if (!stored) return
    for (const locationId of new Set([...Object.keys(stored), ...elsewhere.value])) {
      const sending = stored[locationId]?.sending === true
      if (!sending) setElsewhere(locationId, false)
      else if (!drafts.value[locationId]?.sending) {
        setElsewhere(locationId, true)
        globalThis.setTimeout(() => setElsewhere(locationId, false), OTHER_TAB_MS)
      }
    }
    drafts.value = stored
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey) refresh()
  }
  globalThis.addEventListener?.('storage', onStorage)
  globalThis.addEventListener?.('focus', refresh)
  onScopeDispose(() => {
    globalThis.removeEventListener?.('storage', onStorage)
    globalThis.removeEventListener?.('focus', refresh)
  })

  function persist() {
    saved.value = writeStored(storageKey, drafts.value)
  }

  /** A location with nothing saved reads as empty, with no submit key until the first change. */
  function draftFor(locationId: string): Draft {
    return drafts.value[locationId] ?? { ...unsaved, quantities: {}, requests: [] }
  }

  /** Changes the order, unless a send is being checked: then nothing changes until it is known. */
  function update(locationId: string, change: (draft: Draft) => void) {
    refresh()
    if (drafts.value[locationId]?.sending) return
    write(locationId, change)
  }

  function write(locationId: string, change: (draft: Draft) => void) {
    refresh()
    const existing = drafts.value[locationId]
    // A draft is plain data; copying through JSON also unwraps the store's reactive proxy.
    const draft: Draft = existing ? JSON.parse(JSON.stringify(existing)) : emptyDraft()
    change(draft)
    drafts.value = { ...drafts.value, [locationId]: draft }
    persist()
  }

  function setQuantity(locationId: string, productId: string, quantity: Thousandths) {
    update(locationId, (draft) => {
      if (quantity > 0) draft.quantities[productId] = quantity
      else delete draft.quantities[productId]
    })
  }

  function addRequest(locationId: string, text: string): OfficeRequest {
    const request = { id: randomId(), text: text.trim(), quantity: 1000 }
    update(locationId, (draft) => draft.requests.push(request))
    return request
  }

  /** Zero is kept while a quantity is being typed; the screen removes the request when the person is done. */
  function setRequestQuantity(locationId: string, requestId: string, quantity: Thousandths) {
    update(locationId, (draft) => {
      draft.requests = draft.requests.map((request) => (request.id === requestId ? { ...request, quantity } : request))
    })
  }

  function removeRequest(locationId: string, requestId: string) {
    update(locationId, (draft) => {
      draft.requests = draft.requests.filter((request) => request.id !== requestId)
    })
  }

  function setDeliveryDate(locationId: string, deliveryDate: string) {
    update(locationId, (draft) => (draft.deliveryDate = deliveryDate))
  }

  function setDeliveryTime(locationId: string, deliveryTime: DeliveryTimeChoice | null) {
    update(locationId, (draft) => (draft.deliveryTime = deliveryTime))
  }

  function setNote(locationId: string, note: string) {
    update(locationId, (draft) => (draft.note = note))
  }

  /** Replaces the products with those of an earlier order. The submit key is kept. */
  function replaceQuantities(locationId: string, quantities: Record<string, Thousandths>) {
    update(locationId, (draft) => (draft.quantities = { ...quantities }))
  }

  /** Pressing Send: the order is locked until it is known whether the office got it. */
  function markSending(locationId: string) {
    write(locationId, (draft) => (draft.sending = true))
  }

  /** The office did not get it: the same order, same submit key, can be changed and sent again. */
  function unlock(locationId: string) {
    write(locationId, (draft) => (draft.sending = false))
  }

  /** After the office has the order: a fresh draft with a new submit key. */
  function clear(locationId: string) {
    refresh()
    drafts.value = { ...drafts.value, [locationId]: emptyDraft() }
    persist()
  }

  return {
    drafts,
    saved,
    draftFor,
    sendingElsewhere,
    setQuantity,
    addRequest,
    setRequestQuantity,
    removeRequest,
    setDeliveryDate,
    setDeliveryTime,
    setNote,
    replaceQuantities,
    markSending,
    unlock,
    clear,
  }
})
