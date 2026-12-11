import * as z from 'zod'

import type { BusinessBrand } from '../brand'

// The colors are checked again where they reach the page (`shared/brand.ts`).
const front = z.object({
  business: z
    .object({
      name: z.string(),
      primary: z.string().optional(),
      bar: z.string().optional(),
      barStyle: z.string().optional(),
      barColor: z.string().optional(),
      bottomBar: z.string().optional(),
      neutral: z.string().optional(),
      greyColor: z.string().optional(),
      glass: z.unknown().optional(),
      card: z.unknown().optional(),
      productCard: z.unknown().optional(),
      favoriteCard: z.unknown().optional(),
      fieldStyle: z.string().optional(),
      buttonDepth: z.string().optional(),
      topBarDepth: z.string().optional(),
  topBarFlatAtRest: z.boolean().optional(),
  actionsTint: z.string().optional(),
      primaryText: z.string().optional(),
      secondaryText: z.string().optional(),
      shape: z.string().optional(),
      font: z.string().optional(),
      barDark: z.string().optional(),
      background: z.string().optional(),
      mark: z.object({ icon: z.string().optional(), wordmark: z.string().optional(), wordmarkDark: z.string().optional() }).optional(),
    })
    .nullable(),
})

/**
 * The business whose address the app is opened at, before anyone signs in: its name, colors and
 * images, for the sign-in page. Null at an address that is no business's. Throws when it cannot be
 * read, so the page shows no one's brand rather than the wrong one.
 */
export async function readBusinessFront(host: string): Promise<BusinessBrand | null> {
  const url = import.meta.env.VITE_SUPABASE_URL
  if (!url) throw new Error('The Supabase settings are missing.')
  const response = await fetch(`${url}/functions/v1/manifest?front=1&host=${encodeURIComponent(host)}`)
  if (!response.ok) throw new Error(`Reading the business failed: ${response.status}`)
  const { business } = front.parse(await response.json())
  if (!business) return null
  const { mark, ...rest } = business
  return { ...rest, ...(mark && Object.keys(mark).length > 0 ? { mark } : {}) }
}
