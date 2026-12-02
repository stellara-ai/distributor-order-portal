/**
 * The one way the app builds a link it sends to people (an email's button; texts, WhatsApp and
 * phone alerts later): absolute, on the business's own address, and inside the installed app's
 * scope ("/"), so a phone or computer with the app installed can open it there. Never through a
 * redirect or another address. Pure, no I/O: the server finds the business's address.
 */

const HOST = /^(?=.{3,253}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/

/** A link to a page of the app at the business's address. Refuses an address or path that would leave the app. */
export function appLink(host: string, path: string): string {
  if (!HOST.test(host)) throw new Error('Not a business address')
  if (!path.startsWith('/') || path.startsWith('//') || /[\s\\]/.test(path)) throw new Error('Not a path inside the app')
  return new URL(path, `https://${host}`).href
}

/**
 * An order's page for each of its readers: the customer's history of it, the office's order, and
 * for a driver its stop on its delivery day (or that day's list, for an order canceled and no
 * longer a stop).
 */
export function orderLinks(host: string, order: { reference: string; locationId: string; day: string }, stop = true): { chef: string; office: string; driver: string } {
  const reference = encodeURIComponent(order.reference)
  const day = encodeURIComponent(order.day)
  return {
    chef: appLink(host, `/order/history?order=${reference}`),
    office: appLink(host, `/office/orders/${reference}`),
    driver: appLink(host, stop ? `/drive/stops/${encodeURIComponent(order.locationId)}?day=${day}` : `/drive?day=${day}`),
  }
}
