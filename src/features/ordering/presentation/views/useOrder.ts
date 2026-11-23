import { computed } from 'vue'

import { deliveryTimeFor, mayDeliverOn, offeredExactTimes, offeredPeriods } from '@core/delivery'
import type { Thousandths } from '@core/money'
import { deliveryDateChoices, summarizeOrder } from '@core/ordering'

import { usePreferencesStore } from '@/shared/preferences'
import { useCatalogQuery, useSessionQuery, useUsualQuery } from '../../data/queries'
import type { Product } from '../../model'
import { useDraftStore } from '../../state/draft'

/** How many delivery days the review screen offers. */
const DELIVERY_CHOICES = 6

/**
 * The order being prepared for the current location: who it is for, what is in
 * it, and its total. Every ordering screen reads the same state through this.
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

  const catalog = useCatalogQuery(locationId)
  const usual = useUsualQuery(locationId)

  const productsById = computed(
    () => new Map<string, Product>((catalog.data.value?.products ?? []).map((product) => [product.id, product])),
  )
  const usualQuantities = computed(
    () => new Map<string, Thousandths>((usual.data.value ?? []).map((line) => [line.productId, line.usualQuantity])),
  )

  const draft = computed(() => (locationId.value ? drafts.draftFor(locationId.value) : undefined))

  function quantityOf(productId: string): Thousandths {
    return draft.value?.quantities[productId] ?? 0
  }

  /** The draft's products in catalog order, with today's prices. */
  const lines = computed(() =>
    (catalog.data.value?.products ?? [])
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
  /** The chosen day while it may still be asked for, otherwise the next delivery day. */
  const deliveryDate = computed(() => {
    const chosen = draft.value?.deliveryDate
    const { today, deliveryWeekdays } = session.data.value ?? {}
    if (chosen && today && deliveryWeekdays && mayDeliverOn(chosen, today, deliveryWeekdays)) return chosen
    return deliveryChoices.value[0]
  })

  /** What the office lets a chef ask for. */
  const deliveryPeriodChoices = computed(() => (session.data.value ? offeredPeriods(session.data.value.deliveryTimes) : []))
  const exactTimeChoices = computed(() => (session.data.value ? offeredExactTimes(session.data.value.deliveryTimes) : []))
  /** The chosen time with its hours; undefined for any time, or for a time the office has since stopped offering. */
  const deliveryTime = computed(() => {
    const chosen = draft.value?.deliveryTime
    return chosen && session.data.value ? deliveryTimeFor(chosen, session.data.value.deliveryTimes) : undefined
  })
  /** The chosen time is no longer offered: the chef chooses again before sending, so it is never dropped unseen. */
  const deliveryTimeLost = computed(() => Boolean(draft.value?.deliveryTime && session.data.value && !deliveryTime.value))

  function setQuantity(productId: string, quantity: Thousandths) {
    if (locationId.value) drafts.setQuantity(locationId.value, productId, quantity)
  }

  function setLocation(id: string) {
    preferences.locationId = id
  }

  /**
   * Once the business has a photo for any product, every row gets a photo slot,
   * so names stay aligned; a product without one shows an empty tile.
   */
  const showPhotos = computed(() => (catalog.data.value?.products ?? []).some((product) => product.photo))

  /** False until today's prices have arrived; until then no total is shown. */
  const ready = computed(() => catalog.data.value !== undefined)

  const isEmpty = computed(() => summary.value.productCount === 0 && orderedRequests.value.length === 0)

  /**
   * A request at zero stays while its number pad is open, so it does not vanish
   * under the finger; the minus button taking it to zero removes it at once.
   */
  function setRequestQuantity(requestId: string, quantity: Thousandths, typing: boolean) {
    if (!locationId.value) return
    if (quantity === 0 && !typing) drafts.removeRequest(locationId.value, requestId)
    else drafts.setRequestQuantity(locationId.value, requestId, quantity)
  }

  /** When the pad closes on a request at zero, the request leaves the order. */
  function finishRequest(requestId: string) {
    const request = requests.value.find((item) => item.id === requestId)
    if (locationId.value && request && request.quantity === 0) drafts.removeRequest(locationId.value, requestId)
  }

  return {
    session,
    catalog,
    usual,
    locations,
    location,
    locationId,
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
    quantityOf,
    setQuantity,
    setLocation,
    setRequestQuantity,
    finishRequest,
    drafts,
  }
}
