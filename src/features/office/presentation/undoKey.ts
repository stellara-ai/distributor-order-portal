/** How the Undo key is written on this computer: ⌘Z on a Mac, Ctrl+Z elsewhere. */
export function undoKeyLabel(): string {
  const platform = (globalThis.navigator as Navigator & { userAgentData?: { platform?: string } })?.userAgentData?.platform ?? globalThis.navigator?.platform ?? ''
  return /mac/i.test(platform) ? '⌘Z' : 'Ctrl+Z'
}
