import { defineStore } from 'pinia'
import { computed, onScopeDispose, ref } from 'vue'
import * as z from 'zod'

import { type DeliveryTimeChoice, deliveryPeriods } from '@core/delivery'
import type { Thousandths } from '@core/money'

import { randomId, readStored, writeStored } from '@/shared/deviceStorage'
import type { OfficeRequest } from '../model'
import type { DraftContents } from '../model/change'

/**
 * The order being prepared, one per location, and beside it a sent order being
 * changed, kept apart so neither loses the other. Both are kept on this device so they survive
 * a closed app or a lost connection. Prices are never stored here: they are read
 * fresh from the business each time the order is shown. The same order may be open
 * in two tabs: each change starts from what is saved, so neither loses the other's.
 */
const quantitiesSchema = z.record(z.string(), z.number().int().nonnegative())
const requestsSchema = z.array(z.object({ id: z.string(), text: z.string(), quantity: z.number().int().nonnegative() }))
const timeChoiceSchema = z
  .discriminatedUnion('kind', [
    z.object({ kind: z.literal('period'), period: z.enum(deliveryPeriods) }),
    z.object({ kind: z.literal('exact'), at: z.string() }),
  ])
  .nullable()

const draftSchema = z.object({
  quantities: quantitiesSchema,
  requests: requestsSchema,
  deliveryDate: z.string().nullable(),
  /** Null is any time. Kept when the day changes. */
  deliveryTime: timeChoiceSchema.default(null),
  note: z.string(),
  submitKey: z.string(),
  /**
   * True from pressing Send until it is known whether the office got it. While true
   * the order is locked, so a retry sends exactly what was sent; it survives a closed app.
   */
  sending: z.boolean().default(false),
  /** The favorite it was filled from, by its id: the review offers to update that favorite once the products differ. */
  favorite: z.string().optional(),
  /** Set when this is a sent order being changed: which, and as it was when the chef last took it in. */
  change: z
    .object({
      reference: z.string(),
      revision: z.number(),
      base: z.object({
        quantities: quantitiesSchema,
        requests: requestsSchema,
        deliveryDate: z.string().nullable(),
        deliveryTime: timeChoiceSchema,
        note: z.string(),
      }),
      /** Someone else changed the order meanwhile, and their changes were taken in. */
      updated: z.boolean().default(false),
      /** The new order added to it, by its submit key: done with once this is saved. */
      adds: z.string().optional(),
    })
    .optional(),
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

/** Where a location's order being changed is kept, beside its new order. */
const CHANGE = '#change'
const changeKey = (locationId: string) => `${locationId}${CHANGE}`

/** Orders are kept by key: the location's id, or its change key. `keyFor` says which one is in hand. */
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
  function draftFor(key: string): Draft {
    return drafts.value[key] ?? { ...unsaved, quantities: {}, requests: [] }
  }

  /** The order in hand at a location: the sent order being changed, or else the new one. */
  function keyFor(locationId: string): string {
    return drafts.value[changeKey(locationId)]?.change ? changeKey(locationId) : locationId
  }

  /**
   * Takes up a sent order to change; `contents` differs from it when the location's new order
   * is added to it. The new order waits, untouched, until this is saved or left.
   */
  function startChange(locationId: string, reference: string, revision: number, base: DraftContents, contents = base) {
    refresh()
    const adds = contents === base ? undefined : drafts.value[locationId]?.submitKey
    const draft: Draft = { ...contents, submitKey: randomId(), sending: false, change: { reference, revision, base, updated: false, adds } }
    drafts.value = { ...drafts.value, [changeKey(locationId)]: JSON.parse(JSON.stringify(draft)) }
    persist()
  }

  /** The sent order changed meanwhile: carries on from how it is now. */
  function rebaseChange(key: string, revision: number, base: DraftContents, contents: DraftContents) {
    update(key, (draft) => {
      if (draft.change) Object.assign(draft, contents, { change: { ...draft.change, revision, base, updated: true } })
    })
  }

  /** Changes the order, unless a send is being checked: then nothing changes until it is known. */
  function update(key: string, change: (draft: Draft) => void) {
    refresh()
    const held = drafts.value[key]
    // A change saved or left in another tab is gone: there is nothing to write to.
    if (held?.sending || (!held && key.endsWith(CHANGE))) return
    write(key, change)
  }

  function write(key: string, change: (draft: Draft) => void) {
    refresh()
    const existing = drafts.value[key]
    // A draft is plain data; copying through JSON also unwraps the store's reactive proxy.
    const draft: Draft = existing ? JSON.parse(JSON.stringify(existing)) : emptyDraft()
    change(draft)
    drafts.value = { ...drafts.value, [key]: draft }
    persist()
  }

  function setQuantity(key: string, productId: string, quantity: Thousandths) {
    update(key, (draft) => {
      if (quantity > 0) draft.quantities[productId] = quantity
      else delete draft.quantities[productId]
    })
  }

  function addRequest(key: string, text: string): OfficeRequest {
    const request = { id: randomId(), text: text.trim(), quantity: 1000 }
    update(key, (draft) => draft.requests.push(request))
    return request
  }

  /** Zero is kept while a quantity is being typed; the screen removes the request when the person is done. */
  function setRequestQuantity(key: string, requestId: string, quantity: Thousandths) {
    update(key, (draft) => {
      draft.requests = draft.requests.map((request) => (request.id === requestId ? { ...request, quantity } : request))
    })
  }

  /** Puts a request taken out back where it was, as it was: what Undo does. */
  function restoreRequest(key: string, request: OfficeRequest, at: number) {
    update(key, (draft) => {
      if (draft.requests.some((item) => item.id === request.id)) return
      draft.requests.splice(Math.min(at, draft.requests.length), 0, { ...request })
    })
  }

  function removeRequest(key: string, requestId: string) {
    update(key, (draft) => {
      draft.requests = draft.requests.filter((request) => request.id !== requestId)
    })
  }

  function setDeliveryDate(key: string, deliveryDate: string) {
    update(key, (draft) => (draft.deliveryDate = deliveryDate))
  }

  function setDeliveryTime(key: string, deliveryTime: DeliveryTimeChoice | null) {
    update(key, (draft) => (draft.deliveryTime = deliveryTime))
  }

  function setNote(key: string, note: string) {
    update(key, (draft) => (draft.note = note))
  }

  /** Replaces the products with those of an earlier order, or of a favorite, which it then remembers. The submit key is kept. */
  function replaceQuantities(key: string, quantities: Record<string, Thousandths>, favoriteId?: string) {
    update(key, (draft) => {
      draft.quantities = { ...quantities }
      if (favoriteId) draft.favorite = favoriteId
      else delete draft.favorite
    })
  }

  /** Pressing Send: the order is locked until it is known whether the office got it. */
  function markSending(key: string) {
    write(key, (draft) => (draft.sending = true))
  }

  /** The office did not get it: the same order, same submit key, can be changed and sent again. */
  function unlock(key: string) {
    write(key, (draft) => (draft.sending = false))
  }

  /** Leaves a change without saving it: the location's new order is in hand again, as it was. */
  function leaveChange(key: string) {
    refresh()
    const next = { ...drafts.value }
    if (key.endsWith(CHANGE)) delete next[key]
    drafts.value = next
    persist()
  }

  /** After the office has the order: a fresh draft with a new submit key. A change is put away, with the new order it took in. */
  function clear(key: string) {
    refresh()
    if (!key.endsWith(CHANGE)) {
      drafts.value = { ...drafts.value, [key]: emptyDraft() }
      return persist()
    }
    const locationId = key.slice(0, -CHANGE.length)
    const adds = drafts.value[key]?.change?.adds
    const next = { ...drafts.value }
    delete next[key]
    if (adds && next[locationId]?.submitKey === adds) next[locationId] = emptyDraft()
    drafts.value = next
    persist()
  }

  /** Empties a new order not sent. One whose send is being settled, or a sent order being changed, is left alone. */
  function discard(key: string) {
    refresh()
    if (drafts.value[key]?.sending || key.endsWith(CHANGE)) return
    drafts.value = { ...drafts.value, [key]: emptyDraft() }
    persist()
  }

  /** A send being settled is left out: the office may have it. */
  const erasable = computed(() => Object.entries(drafts.value).filter(([, { sending }]) => !sending))

  /** How many orders, new or being changed, hold something the office does not have. */
  const unsent = computed(
    () => erasable.value.filter(([, draft]) => draft.change || draft.requests.length > 0 || Object.keys(draft.quantities).length > 0).length,
  )

  /** Another person takes over the device. */
  function eraseUnsent() {
    refresh()
    drafts.value = Object.fromEntries(Object.entries(drafts.value).filter(([, { sending }]) => sending))
    persist()
  }

  return {
    drafts,
    saved,
    unsent,
    discard,
    eraseUnsent,
    draftFor,
    keyFor,
    startChange,
    rebaseChange,
    leaveChange,
    sendingElsewhere,
    setQuantity,
    addRequest,
    setRequestQuantity,
    removeRequest,
    restoreRequest,
    setDeliveryDate,
    setDeliveryTime,
    setNote,
    replaceQuantities,
    markSending,
    unlock,
    clear,
  }
})
