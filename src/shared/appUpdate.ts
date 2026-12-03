import { onScopeDispose, type Ref, watch } from 'vue'
import { useRouter } from 'vue-router'

/** How often an open app asks whether a new version is out. */
export const CHECK_EVERY_MS = 60 * 60 * 1000
/** Away this long, coming back counts as starting again: nothing typed before is still in hand. */
export const AWAY_MS = 30 * 60 * 1000

/**
 * Whether something typed may still be in hand: the person typed in a field since the app started,
 * since the screen last changed, or since they came back after being away `AWAY_MS` or more. Until
 * then a new version takes over at once, reloading the app: taps hold nothing a reload could lose, and
 * orders not sent are kept on the device. With something typed, it waits for the next screen change
 * (leaving the screen leaves what was typed), or for the Reload notice.
 */
export function touchedSince(touchedAt: number | undefined, cameBackAt: number | undefined): boolean {
  return touchedAt !== undefined && (cameBackAt === undefined || touchedAt >= cameBackAt)
}

/**
 * Keeps an installed app current: asks for a new version when it starts, every hour, and each time it
 * comes back on screen (a phone's app is resumed, not reloaded, so it would otherwise never ask), and
 * puts a new one in place at once unless something typed is in hand (`touchedSince`); then at the next
 * screen change. Meanwhile `needRefresh` stays true, for the Reload notice. Opening an alert changes
 * the screen, so it always lands on the newest version.
 */
export function useAppUpdate(sw: {
  needRefresh: Ref<boolean>
  apply: () => void
  /** Asks the server whether a new version is out. */
  check: () => Promise<void>
}) {
  let touchedAt: number | undefined
  /** When the screen last changed, or the app came back after being away a while: typing before it no longer counts. */
  let cameBackAt: number | undefined
  let hiddenAt: number | undefined
  const mayReloadNow = () => !touchedSince(touchedAt, cameBackAt)

  /** Typing in a field: a tap on a button or a row holds nothing a reload could lose. */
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
  window.addEventListener('input', touch, options)
  document.addEventListener('visibilitychange', visibility)
  const timer = setInterval(() => void sw.check(), CHECK_EVERY_MS)
  // A new screen starts fresh: what was typed on the last one is behind the person, so a waiting version goes in.
  // Another of the same kind (the next order, swiped to) is not a new screen: no reload lands mid-swipe.
  const stopRoutes = useRouter().afterEach((to, from, failure) => {
    if (failure || to.name === from.name) return
    cameBackAt = Date.now()
    if (sw.needRefresh.value) sw.apply()
  })
  onScopeDispose(() => {
    window.removeEventListener('input', touch, options)
    stopRoutes()
    document.removeEventListener('visibilitychange', visibility)
    clearInterval(timer)
  })

  watch(sw.needRefresh, (ready) => {
    if (ready && mayReloadNow()) sw.apply()
  })
}
