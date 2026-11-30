import * as z from 'zod'

import { allRows } from './catalog'
import { api } from './client'

const PHOTO_LINK_SECONDS = 3600
/** A link is given out again until ten minutes before it ends, so a list read again does not load its photos again. */
const PHOTO_REUSE_MS = (PHOTO_LINK_SECONDS - 600) * 1000

/** Turns kept photo paths into links the screen can show; keeps the links it gave until near their end. */
export function createPhotoLinks(now: () => number = Date.now) {
  const links = new Map<string, { url: string; until: number }>()
  return async (paths: readonly string[]): Promise<Map<string, string>> => {
    const wanted = [...new Set(paths)].filter((path) => (links.get(path)?.until ?? 0) <= now())
    if (wanted.length > 0) {
      const { data, error } = await api().storage.from('product-photos').createSignedUrls(wanted, PHOTO_LINK_SECONDS)
      // A screen without photos still works.
      if (error) console.error('Reading the product photos failed', error)
      else for (const { path, signedUrl } of data) if (path && signedUrl) links.set(path, { url: signedUrl, until: now() + PHOTO_REUSE_MS })
    }
    return new Map(paths.flatMap((path) => (links.has(path) ? [[path, links.get(path)?.url ?? '']] : [])))
  }
}

const photoRows = z.array(z.object({ id: z.string(), photo_path: z.string() }))

/** Every product of the person's business that has a photo, by product id, for the office's and the driver's lines. */
export function createProductPhotoReader(now: () => number = Date.now) {
  const sign = createPhotoLinks(now)
  return async (): Promise<Record<string, string>> => {
    const rows = photoRows.parse(
      await allRows('the product photos', (from, to) => api().from('products').select('id, photo_path').not('photo_path', 'is', null).order('id').range(from, to)),
    )
    const links = await sign(rows.map((row) => row.photo_path))
    return Object.fromEntries(rows.flatMap((row) => (links.has(row.photo_path) ? [[row.id, links.get(row.photo_path) ?? '']] : [])))
  }
}
