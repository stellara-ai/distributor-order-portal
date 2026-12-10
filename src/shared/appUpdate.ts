import { onScopeDispose, ref, type Ref, watch } from 'vue'

import { checkRelease, outOfDate } from './appRelease'

/** How often an open app asks whether a new version is out. */
export const CHECK_EVERY_MS = 60 * 60 * 1000
/** Away this long, coming back counts as starting again: nothing begun before is still in hand. */
export const AWAY_MS = 30 * 60 * 1000

/**
 * Whether the screen is "Page not found". A link to a page newer than this copy lands there (a phone
 * keeps the version it saved), and nothing on it can be lost, so a newer version takes over even
 * after a tap: the link then opens the page it was for.
 */
export const onUnknownPage = ref(false)

/**
 * Whether someone is at work: they tapped, typed or pressed a key since the app started, or since they
 * came back after being away `AWAY_MS` or more. Opening the app from an alert starts it, so it counts
 * as not yet at work.
 */
export function touchedSince(touchedAt: number | undefined, cameBackAt: number | undefined): boolean {
  return touchedAt !== undefined && (cameBackAt === undefined || touchedAt >= cameBackAt)
}

/**
 * Keeps an installed app current without ever reloading under someone at work (owner, 2026-12-03).
 * It asks for a new version when it starts, every hour, and each time it comes back on screen (a
 * phone's app is resumed, not reloaded, so it would otherwise never ask). A new version takes over by
 * itself only while nobody is at work (`touchedSince`): as the app starts, or on coming back after a
 * while. Otherwise `needRefresh` stays true and the notice offers Reload, at the person's choosing.
 * A copy the server no longer works with (`outOfDate`) reloads the same way, and until then saves nothing.
 */
export function useAppUpdate(sw: {
  needRefresh: Ref<boolean>
  apply: () => void
  /** Asks the server whether a new version is out. */
  check: () => Promise<void>
}) {
  let touchedAt: number | undefined
  /** When the app came back after being away a while: what was done before no longer counts. */
  let cameBackAt: number | undefined
  let hiddenAt: number | undefined
  const idle = () => !touchedSince(touchedAt, cameBackAt)

  function check() {
    void sw.check()
    void checkRelease()
  }
  /** While nobody is at work: the waiting version, else (out of date with none waiting yet) the page again. */
  function takeOver() {
    if (!idle() && !onUnknownPage.value) return
    if (sw.needRefresh.value) sw.apply()
    else if (outOfDate.value) window.location.reload()
  }

  const touch = () => (touchedAt = Date.now())
  function visibility() {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now()
      return
    }
    const away = hiddenAt === undefined ? 0 : Date.now() - hiddenAt
    hiddenAt = undefined
    if (away >= AWAY_MS) cameBackAt = Date.now()
    check()
    takeOver()
  }

  const options = { capture: true, passive: true }
  const used = ['pointerdown', 'keydown', 'input'] as const
  for (const kind of used) window.addEventListener(kind, touch, options)
  document.addEventListener('visibilitychange', visibility)
  const timer = setInterval(check, CHECK_EVERY_MS)
  void checkRelease()
  onScopeDispose(() => {
    for (const kind of used) window.removeEventListener(kind, touch, options)
    document.removeEventListener('visibilitychange', visibility)
    clearInterval(timer)
  })

  watch(sw.needRefresh, (ready) => ready && takeOver())
  watch(onUnknownPage, (lost) => {
    if (!lost) return
    check()
    takeOver()
  })
  watch(outOfDate, (old) => {
    if (!old) return
    void sw.check()
    takeOver()
  })
}
