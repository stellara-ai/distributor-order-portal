import { onScopeDispose, type Ref, watch } from 'vue'

/** How often an open app asks whether a new version is out. */
export const CHECK_EVERY_MS = 60 * 60 * 1000
/** Away this long, coming back counts as starting again: nothing typed then is still in hand. */
export const AWAY_MS = 30 * 60 * 1000

/**
 * Whether the person has touched the app since it started, or since they came back after being away
 * `AWAY_MS` or more. Until they have, a new version may take over at once, reloading the app, instead
 * of offering Reload: orders not sent are kept on the device, so a reload never loses them, and
 * anything typed in a form needed a touch, after which the app waits for its Reload button.
 */
export function touchedSince(touchedAt: number | undefined, cameBackAt: number | undefined): boolean {
  return touchedAt !== undefined && (cameBackAt === undefined || touchedAt >= cameBackAt)
}

/**
 * Keeps an installed app current: asks for a new version when it starts, every hour, and each time it
 * comes back on screen (a phone's app is resumed, not reloaded, so it would otherwise never ask), and
 * puts a new one in place at once while the person has not touched it (`touchedSince`). Otherwise
 * `needRefresh` stays true, for the Reload notice.
 */
export function useAppUpdate(sw: {
  needRefresh: Ref<boolean>
  apply: () => void
  /** Asks the server whether a new version is out. */
  check: () => Promise<void>
}) {
  let touchedAt: number | undefined
  /** When the app came back after being away a while: touches before it no longer count. */
  let cameBackAt: number | undefined
  let hiddenAt: number | undefined
  const mayReloadNow = () => !touchedSince(touchedAt, cameBackAt)

  const touch = () => (touchedAt = Date.now())
  function visibility() {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now()
      return
    }
    const away = hiddenAt === undefined ? 0 : Date.now() - hiddenAt
    hiddenAt = undefined
    if (away >= AWAY_MS) cameBackAt = Date.now()
    void sw.check()
    if (sw.needRefresh.value && mayReloadNow()) sw.apply()
  }

  const options = { capture: true, passive: true }
  window.addEventListener('pointerdown', touch, options)
  window.addEventListener('keydown', touch, options)
  document.addEventListener('visibilitychange', visibility)
  const timer = setInterval(() => void sw.check(), CHECK_EVERY_MS)
  onScopeDispose(() => {
    window.removeEventListener('pointerdown', touch, options)
    window.removeEventListener('keydown', touch, options)
    document.removeEventListener('visibilitychange', visibility)
    clearInterval(timer)
  })

  watch(sw.needRefresh, (ready) => {
    if (ready && mayReloadNow()) sw.apply()
  })
}
