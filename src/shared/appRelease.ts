import { ref } from 'vue'
import * as z from 'zod'

import { readPublishedRelease } from './api/publishedRelease'

/**
 * Whether this copy of the app is older than the oldest the server still works with. The site
 * publishes that number as /release.json (vite.config.ts, from app-release.json); it is raised only
 * for a release that breaks older copies. Out of date, the app must reload before it saves anything:
 * `callUseCase` refuses, and the Reload notice cannot be closed.
 */
export const outOfDate = ref(false)

/** The number this build carries. */
export const thisRelease: number = typeof __APP_RELEASE__ === 'number' ? __APP_RELEASE__ : 0

const published = z.object({ release: z.number().int() })

/** Whether the published number says a copy with `own` must reload. Anything unreadable says no. */
export function mustReload(own: number, answer: unknown): boolean {
  const read = published.safeParse(answer)
  return read.success && read.data.release > own
}

/** Asks the site. Offline or unreadable, nothing changes; the next check asks again. */
export async function checkRelease(): Promise<void> {
  if (mustReload(thisRelease, await readPublishedRelease())) outOfDate.value = true
}

/** Thrown in place of saving while out of date: the screen says it failed, the notice says to reload. */
export class OutOfDateError extends Error {
  constructor() {
    super('This version is out of date: reload before saving.')
    this.name = 'OutOfDateError'
  }
}
