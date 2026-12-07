import { readBusinessFront } from '@/shared/api/businessFront'
import { applyBrand, brandFont, rememberedBrand } from '@/shared/brand'

/** The longest the first screen waits for the business's brand and font, so a slow connection never holds the app back. */
const MOST_WAIT_MS = 1500

/** Its answer, or undefined once the time is up. */
const before = <T>(work: Promise<T>, deadline: number): Promise<T | undefined> =>
  Promise.race([work, new Promise<undefined>((done) => setTimeout(() => done(undefined), Math.max(0, deadline - Date.now())))])

/**
 * Puts the business's brand on the page before the first screen draws, so the app's own look never
 * flashes before a business's (white label). The brand remembered on this device for this address
 * goes on at once; on a first visit the business at this address is read first. Then its font, when
 * the app carries it. Each waits at most MOST_WAIT_MS in all; the screens put the latest brand on
 * when their session arrives.
 */
export async function brandBeforeFirstFrame(demo: boolean): Promise<void> {
  const deadline = Date.now() + MOST_WAIT_MS
  const remembered = rememberedBrand()
  applyBrand(remembered)
  let brand = remembered
  if (!brand && !demo) {
    brand = (await before(readBusinessFront(location.host).catch(() => null), deadline)) ?? undefined
    if (brand) applyBrand(brand)
  }
  const font = brandFont(brand)
  if (font && 'fonts' in document) await before(Promise.all([400, 600, 700].map((weight) => document.fonts.load(`${weight} 1em "${font}"`))).catch(() => undefined), deadline)
}
