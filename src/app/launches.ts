import type { Router } from 'vue-router'

/**
 * A link clicked while the installed app is open lands in that same window (the manifest's
 * `launch_handler`, Chrome and Edge): the browser hands the link here instead of loading the page
 * again, and the router opens it, so nothing in progress (an order being put together) is lost.
 */

interface LaunchParams {
  targetURL?: string
}
interface LaunchQueue {
  setConsumer(consumer: (params: LaunchParams) => void): void
}

/** The path to open for a launch, or undefined for one that is not this app's page or is already open. */
export function launchPath(target: string | undefined, origin: string, current: string): string | undefined {
  if (!target) return undefined
  let url: URL
  try {
    url = new URL(target)
  } catch {
    return undefined
  }
  if (url.origin !== origin) return undefined
  const path = `${url.pathname}${url.search}${url.hash}`
  return path === current ? undefined : path
}

export function routeLaunches(router: Router, queue: LaunchQueue | undefined = (window as Window & { launchQueue?: LaunchQueue }).launchQueue): void {
  queue?.setConsumer((params) => {
    const path = launchPath(params.targetURL, location.origin, router.currentRoute.value.fullPath)
    if (path) void router.push(path)
  })
}
