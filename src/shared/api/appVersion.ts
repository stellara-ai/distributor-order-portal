/**
 * Asks the server for the service worker without any cache in the way, then lets the browser compare
 * it with the one it has (vite-plugin-pwa's guide on periodic updates). Not while offline, nor while
 * one is already being installed.
 */
export async function checkForUpdate(swUrl: string, registration: ServiceWorkerRegistration | undefined): Promise<void> {
  if (!registration || registration.installing || !navigator.onLine) return
  try {
    const answer = await fetch(swUrl, { cache: 'no-store', headers: { 'cache-control': 'no-cache' } })
    if (answer.status === 200) await registration.update()
  } catch (error) {
    // Offline or the server busy: the next check tries again; nothing waits on this.
    console.warn('Checking for a new version failed', error)
  }
}
