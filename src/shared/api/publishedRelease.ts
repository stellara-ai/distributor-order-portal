/** The release the site publishes (/release.json), past every cache; undefined when offline or it fails. */
export async function readPublishedRelease(): Promise<unknown> {
  if (!navigator.onLine) return undefined
  try {
    const answer = await fetch('/release.json', { cache: 'no-store' })
    return answer.ok ? await answer.json() : undefined
  } catch (error) {
    // Offline or the site busy: the next check asks again; nothing waits on this.
    console.warn('Checking the release failed', error)
    return undefined
  }
}
