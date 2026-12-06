/**
 * See as a customer (owner, 2026-12-06): the one location someone in the office is looking at as its
 * people see it, kept for this tab only. While it is set, the ordering screen opens for the office,
 * shows that location alone, view only, under a banner with Exit. The server recorded it as it began
 * (`seeAsCustomer`); every change from the ordering screen is still refused there, since the office
 * holds no ordering permission.
 */
import * as z from 'zod'

const key = 'order-portal.customer-view'
const shape = z.object({ locationId: z.string(), locationName: z.string(), clientId: z.string(), clientName: z.string(), back: z.string() })
export type CustomerView = z.infer<typeof shape>

export function customerView(): CustomerView | undefined {
  try {
    const saved = sessionStorage.getItem(key)
    const read = saved ? shape.safeParse(JSON.parse(saved)) : undefined
    return read?.success ? read.data : undefined
  } catch {
    return undefined
  }
}

/** Starts it and opens the ordering screen afresh, so nothing the office had read is shown as the customer's. */
export function openCustomerView(view: CustomerView): void {
  sessionStorage.setItem(key, JSON.stringify(view))
  window.location.assign(`${import.meta.env.BASE_URL}order`)
}

/** Ends it and goes back to where it was opened, afresh. */
export function closeCustomerView(): void {
  const back = customerView()?.back
  sessionStorage.removeItem(key)
  window.location.assign(back ?? `${import.meta.env.BASE_URL}office`)
}
