import { type CustomerFeatures, customerFeatures } from '@core/customerFeatures'
import { computed, watch } from 'vue'

import { cancelAsked } from '@core/cancelRequest'
import { canChefChange } from '@core/chefChanges'
import { deliveryTimeFor, mayDeliverOn, offeredExactTimes, offeredPeriods } from '@core/delivery'
import type { Thousandths } from '@core/money'
import { deliveryDateChoices, summarizeOrder } from '@core/ordering'

import { usePreferencesStore } from '@/shared/preferences'
import { useCatalogQuery, useChangingHistoryQuery, useSessionQuery, useUsualQuery } from '../../data/queries'
import type { PastOrder, Product } from '../../model'
import { addContents, contentsOf, heldByOffice, mergeContents, productsWithOrder, sameContents } from '../../model/change'
import { useDraftStore } from '../../state/draft'

/** How many delivery days the review screen offers. */
const DELIVERY_CHOICES = 5

/** Before the session is read: nothing beyond ordering shows, so nothing appears and then goes. */
const noFeatures = Object.fromEntries(customerFeatures.map((feature) => [feature, false])) as CustomerFeatures

/**
 * The order in hand for the current location, a new one or a sent one being changed:
 * who it is for, what is in it, and its total. Every ordering screen reads the same state through this.
 */

export function useOrder() {
  const preferences = usePreferencesStore()
  const drafts = useDraftStore()
  const session = useSessionQuery()

  const locations = computed(() => session.data.value?.locations ?? [])
  const location = computed(
    () => locations.value.find((item) => item.id === preferences.locationId) ?? locations.value[0],
  )
  const locationId = computed(() => location.value?.id)
  /** What the person may do here; everything where the session does not say (the demo). */
  const may = computed(() => (locationId.value && session.data.value?.mayAt?.[locationId.value]) || { place: true, change: true })

  const catalog = useCatalogQuery(locationId)
  const usual = useUsualQuery(locationId)

  const draftKey = computed(() => (locationId.value ? drafts.keyFor(locationId.value) : undefined))
  const draft = computed(() => (draftKey.value ? drafts.draftFor(draftKey.value) : undefined))

  /** The sent order being changed, as this device knows it. */
  const change = computed(() => draft.value?.change)
  const history = useChangingHistoryQuery(
    locationId,
    computed(() => change.value !== undefined),
  )
  /** The same order as the office has it now; undefined until it loads. */
  const changing = computed(() =>
    change.value ? history.data.value?.find((past) => past.reference === change.value?.reference) : undefined,
  )
  /** The office confirmed it meanwhile, or someone asked to cancel it: nothing more can be changed from here. */
  const changeClosed = computed(() => {
    if (!change.value || draft.value?.sending || !history.data.value) return false
    return !changing.value || !canChefChange(changing.value.status) || cancelAsked(changing.value)
  })
  /** It closed because someone asked to cancel it, or the office canceled it. */
  const changeCanceled = computed(() => changeClosed.value && changing.value !== undefined && (cancelAsked(changing.value) || changing.value.status === 'canceled'))
  const changeMade = computed(() => Boolean(draft.value && change.value && !sameContents(draft.value, change.value.base)))

  /** The business's products. While a sent order is changed, what is on it keeps the price it was ordered at. */
  const products = computed<Product[]>(() => {
    const listed = catalog.data.value?.products ?? []
    return changing.value ? productsWithOrder(listed, changing.value) : listed
  })
  const productsById = computed(() => new Map<string, Product>(products.value.map((product) => [product.id, product])))
  const usualQuantities = computed(
    () => new Map<string, Thousandths>((usual.data.value ?? []).map((line) => [line.productId, line.usualQuantity])),
  )

  function quantityOf(productId: string): Thousandths {
    return draft.value?.quantities[productId] ?? 0
  }

  /** The draft's products in catalog order, with today's prices. */
  const lines = computed(() =>
    products.value
      .filter((product) => quantityOf(product.id) > 0)
      .map((product) => ({ product, quantity: quantityOf(product.id) })),
  )

  const summary = computed(() =>
    summarizeOrder(lines.value.map(({ product, quantity }) => ({ unitPrice: product.unitPrice, quantity }))),
  )

  /** Every request, including one at zero while its quantity is being typed. */
  const requests = computed(() => draft.value?.requests ?? [])
  /** The requests that count: those with a quantity. */
  const orderedRequests = computed(() => requests.value.filter((request) => request.quantity > 0))

  const deliveryChoices = computed(() =>
    session.data.value
      ? deliveryDateChoices(session.data.value.today, session.data.value.deliveryWeekdays, DELIVERY_CHOICES)
      : [],
  )
  /** The chosen day while it may still be asked for, otherwise the next delivery day. An order being changed may keep its day. */
  const deliveryDate = computed(() => {
    const chosen = draft.value?.deliveryDate
    if (chosen && chosen === change.value?.base.deliveryDate) return chosen
    const { today, deliveryWeekdays } = session.data.value ?? {}
    if (chosen && today && deliveryWeekdays && mayDeliverOn(chosen, today, deliveryWeekdays)) return chosen
    return deliveryChoices.value[0]
  })

  /** What the office lets a chef ask for. */
  const deliveryPeriodChoices = computed(() => (session.data.value ? offeredPeriods(session.data.value.deliveryTimes, changing.value?.deliveryTime) : []))
  const exactTimeChoices = computed(() => (session.data.value ? offeredExactTimes(session.data.value.deliveryTimes, changing.value?.deliveryTime) : []))
  /** The chosen time with its hours; undefined for any time, or for a time the office has since stopped offering. */
  const deliveryTime = computed(() => {
    const chosen = draft.value?.deliveryTime
    return chosen && session.data.value ? deliveryTimeFor(chosen, session.data.value.deliveryTimes, changing.value?.deliveryTime) : undefined
  })
  /** The chosen time is no longer offered: the chef chooses again before sending, so it is never dropped unseen. */
  const deliveryTimeLost = computed(() => Boolean(draft.value?.deliveryTime && session.data.value && !deliveryTime.value))

  function setQuantity(productId: string, quantity: Thousandths) {
    if (draftKey.value) drafts.setQuantity(draftKey.value, productId, quantity)
  }

  function setLocation(id: string) {
    preferences.locationId = id
  }

  /**
   * Once the business has a photo for any product, every row gets a photo slot,
   * so names stay aligned; a product without one shows an empty tile. Never when the business turned
   * product photos off.
   */
  /** What the business lets this client's people use. */
  const features = computed<CustomerFeatures>(() => session.data.value?.features ?? noFeatures)
  const showPhotos = computed(() => session.data.value?.brand?.productPhotos !== false && (catalog.data.value?.products ?? []).some((product) => product.photo))

  /** False until today's prices, and those of an order being changed, have arrived; until then no total is shown. */
  const ready = computed(() => catalog.data.value !== undefined && (!change.value || history.data.value !== undefined))

  /** A new order, not one already sent, and no send of it being settled. */
  const clearable = computed(() => !change.value && !isEmpty.value && !draft.value?.sending)

  const isEmpty = computed(() => summary.value.productCount === 0 && orderedRequests.value.length === 0)

  /**
   * A request at zero stays while its number pad is open, so it does not vanish
   * under the finger; the minus button taking it to zero removes it at once.
   */
  function setRequestQuantity(requestId: string, quantity: Thousandths, typing: boolean) {
    if (!draftKey.value) return
    if (quantity === 0 && !typing) drafts.removeRequest(draftKey.value, requestId)
    else drafts.setRequestQuantity(draftKey.value, requestId, quantity)
  }

  /** When the pad closes on a request at zero, the request leaves the order. */
  function finishRequest(requestId: string) {
    const request = requests.value.find((item) => item.id === requestId)
    if (draftKey.value && request && request.quantity === 0) drafts.removeRequest(draftKey.value, requestId)
  }

  /** Whether this order can be taken up to change: not confirmed, and no other being changed or sent. */
  function canStartChange(past: PastOrder): boolean {
    if (!may.value.change || !canChefChange(past.status) || cancelAsked(past) || draft.value?.sending) return false
    return !change.value || change.value.reference === past.reference
  }

  /** Takes up a sent order to change, or carries on with it. */
  function startChange(past: PastOrder): boolean {
    if (!canStartChange(past)) return false
    if (!change.value) drafts.startChange(past.locationId, past.reference, past.revision, contentsOf(past))
    return true
  }

  /** Whether the new order in hand can be added to a sent one: never to a line the office changed, which is the office's. */
  function canAddTo(past: PastOrder): boolean {
    if (change.value || isEmpty.value || !canStartChange(past)) return false
    const held = new Set(heldByOffice(past))
    return !lines.value.some((line) => held.has(line.product.id))
  }

  /** Takes up a sent order with the new order in hand added to it, to check and save. */
  function addTo(past: PastOrder): boolean {
    if (!draft.value || !canAddTo(past)) return false
    const base = contentsOf(past)
    drafts.startChange(past.locationId, past.reference, past.revision, base, addContents(base, draft.value))
    return true
  }

  function clear() {
    if (draftKey.value && clearable.value) drafts.discard(draftKey.value)
  }

  function leaveChange() {
    if (draftKey.value && change.value) drafts.leaveChange(draftKey.value)
  }

  return {
    session,
    catalog,
    usual,
    locations,
    location,
    locationId,
    may,
    draftKey,
    change,
    changing,
    changeClosed,
    changeCanceled,
    changeMade,
    canStartChange,
    startChange,
    canAddTo,
    addTo,
    leaveChange,
    clearable,
    clear,
    products,
    productsById,
    usualQuantities,
    draft,
    lines,
    summary,
    requests,
    orderedRequests,
    deliveryChoices,
    deliveryDate,
    deliveryPeriodChoices,
    exactTimeChoices,
    deliveryTime,
    deliveryTimeLost,
    isEmpty,
    ready,
    showPhotos,
    features,
    quantityOf,
    setQuantity,
    setLocation,
    setRequestQuantity,
    finishRequest,
    drafts,
  }
}

/**
 * Someone else changed the order while the chef has it open: their changes are taken in
 * and the chef's kept, so neither is lost and the next save is made from what the office
 * has. Called once, by the ordering frame.
 */
export function useKeepChangeCurrent(order: ReturnType<typeof useOrder>) {
  watch(
    () => [order.changing.value, order.change.value, order.draft.value?.sending] as const,
    ([latest, change, sending]) => {
      const key = order.draftKey.value
      const draft = order.draft.value
      if (!latest || !change || !draft || !key || sending || order.changeClosed.value || latest.revision <= change.revision) return
      order.drafts.rebaseChange(key, latest.revision, contentsOf(latest), mergeContents(draft, change.base, latest))
    },
    { immediate: true },
  )
}
