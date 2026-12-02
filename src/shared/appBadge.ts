/**
 * The count on the installed app's icon (iPhone with alerts on, Chrome and Edge on a computer):
 * the person's unread notifications, as the bell shows them. Where the device has no count on
 * icons, nothing happens. The service worker sets the same count when an alert comes in.
 */
type Badging = Navigator & { setAppBadge?: (count: number) => Promise<void>; clearAppBadge?: () => Promise<void> }

export function showOnAppIcon(count: number | undefined): void {
  const device = globalThis.navigator as Badging | undefined
  if (!device?.setAppBadge || count === undefined) return
  const done = count > 0 ? device.setAppBadge(count) : (device.clearAppBadge?.() ?? device.setAppBadge(0))
  // Refused (alerts not allowed on an iPhone): the icon simply shows no count.
  void done.catch(() => undefined)
}
