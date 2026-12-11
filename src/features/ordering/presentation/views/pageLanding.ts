/**
 * Whether an ordering screen is the first one shown since the page loaded (a refresh, or the app opened anew),
 * not one reached from another screen. `OrderLayout` marks the page as moved once any ordering screen has shown.
 */
let moved = false

export const landedHere = (): boolean => !moved
export function markShown(): void {
  moved = true
}
