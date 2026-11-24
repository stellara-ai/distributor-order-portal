/**
 * After the screen moves on to another order, the same spot or key acts on that one: for
 * a moment a press is taken as a second press of the first, and ignored.
 */
const IGNORED_MS = 1000
let movedAt = -Infinity

/** The screen has just put another order, or another button, where the person was pressing. */
export function movedOn(): void {
  movedAt = performance.now()
}

export function tooSoon(): boolean {
  return performance.now() - movedAt < IGNORED_MS
}
