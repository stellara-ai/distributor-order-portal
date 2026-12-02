/**
 * Generating product photos in Supabase: the office's side (as the person, saved with the server's
 * key for them) and the photos function's side (the server's key, for no person). The picture the
 * generator makes is kept as it came, resized by Supabase Storage into the two square sizes, and
 * removed once those are kept.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { appLink } from '../core/appLink.ts'
import type { Language } from '../core/notifications.ts'
import { RefusedError } from '../core/orderInput.ts'
import { photoNotice } from '../core/photoNotices.ts'
import { photoSizes, photoType } from '../core/products.ts'
import type { PhotoGeneration, PhotoWorker } from '../use-cases/productPhotos.ts'
import { loadAppHost } from './messagingStore.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const BUCKET = 'product-photos'
/** Where a generated picture waits, full size, while it is resized: over the photos' own 1 MB limit. */
const ORIGINALS = 'photo-originals'
/** The largest picture taken from the generator. */
const MAX_PICTURE = 15_000_000

const placeRows = z.array(z.object({ business_id: z.string() }))
const productRow = z.object({ name_en: z.string(), unit_en: z.string() })
const generatorRow = z.object({ endpoint: z.string(), token: z.string().nullable() }).nullable()

export function createPhotoGeneration({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): PhotoGeneration {
  async function business(): Promise<string> {
    const result = await asPerson.from('memberships').select('business_id').eq('user_id', userId).is('client_id', null).is('removed_at', null).order('created_at').limit(1)
    const [place] = rowsOf('the office', placeRows, result)
    if (!place) throw new RefusedError('not_allowed')
    return place.business_id
  }
  const who = async () => ({ p_user: userId, p_via: via, p_business: await business() })

  return {
    async product(productId) {
      const row = rowsOf('the product', productRow.nullable(), await asPerson.from('products').select('name_en, unit_en').eq('id', productId).eq('business_id', await business()).maybeSingle())
      return row ? { name: row.name_en, unit: row.unit_en } : undefined
    },
    async request(productId) {
      return z.object({ id: z.string(), started: z.boolean() }).parse(savedBy('Asking for the photo', await asServer.rpc('request_product_photo', { ...(await who()), p_product: productId })))
    },
    async generator() {
      const found = generatorRow.parse(savedBy('Reading the photo generator', await asServer.rpc('photo_generator', { p_business: await business() })))
      return found ?? undefined
    },
    async ask(generator, body) {
      // UNVERIFIED: the header a Votel webhook trigger's security token is read from.
      const response = await fetch(generator.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(generator.token ? { 'X-Webhook-Token': generator.token } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) })
      if (!response.ok) throw new Error(`The generator answered ${response.status}`)
    },
    async fail(requestId) {
      savedBy('Failing the photo request', await asServer.rpc('fail_product_photo', { p_request: requestId, p_told: true }))
    },
    async answer(requestId, answer) {
      const result = savedBy('Answering the photo', await asServer.rpc('answer_product_photo', { ...(await who()), p_request: requestId, p_answer: answer }))
      return z.object({ unused: z.array(z.string()) }).parse(result).unused
    },
    async removePhotos(paths) {
      await removeFiles(asServer, paths)
    },
  }
}

async function removeFiles(asServer: SupabaseClient, paths: string[]): Promise<void> {
  if (paths.length === 0) return
  // A file left behind costs little; a failed removal never undoes the change.
  const { error } = await asServer.storage.from(BUCKET).remove(paths)
  if (error) console.error('Removing photo files failed', error.message)
}

const waitingRow = z.object({ business_id: z.string(), product_id: z.string(), requested_by: z.string() }).nullable()
const untoldRows = z.array(z.object({ id: z.string(), business_id: z.string(), product_id: z.string(), requested_by: z.string() }))

export function createPhotoWorker(asServer: SupabaseClient, project: { url: string; key: string }): PhotoWorker {
  /** The waiting picture at one size, square, as WebP: Supabase Storage resizes a kept picture on request. */
  async function resized(path: string, size: number) {
    const address = `${project.url}/storage/v1/render/image/authenticated/${ORIGINALS}/${path.split('/').map(encodeURIComponent).join('/')}?width=${size}&height=${size}&resize=cover&quality=80`
    const response = await fetch(address, { headers: { Authorization: `Bearer ${project.key}`, apikey: project.key, Accept: 'image/webp,image/jpeg' }, signal: AbortSignal.timeout(30_000) })
    if (!response.ok) throw new Error(`Resizing the photo answered ${response.status}`)
    const bytes = new Uint8Array(await response.arrayBuffer())
    const type = photoType(bytes)
    if (!type) throw new Error('Resizing gave neither WebP nor JPEG')
    return { bytes, type }
  }

  return {
    async waiting(requestId) {
      const since = new Date(Date.now() - 5 * 60_000).toISOString()
      const row = rowsOf('the photo request', waitingRow, await asServer.from('product_photo_requests').select('business_id, product_id, requested_by').eq('id', requestId).eq('status', 'waiting').gt('created_at', since).maybeSingle())
      return row ? { businessId: row.business_id, productId: row.product_id, requestedBy: row.requested_by } : undefined
    },
    async download(url) {
      const response = await fetch(url, { signal: AbortSignal.timeout(30_000) })
      if (!response.ok) throw new Error(`The generated picture answered ${response.status}`)
      if (Number(response.headers.get('content-length') ?? 0) > MAX_PICTURE) throw new Error('The generated picture is too large')
      const bytes = new Uint8Array(await response.arrayBuffer())
      if (bytes.byteLength > MAX_PICTURE) throw new Error('The generated picture is too large')
      return bytes
    },
    async resize(request, original) {
      const path = `${request.businessId}/${request.productId}/${request.id}-original`
      const isPng = original[0] === 0x89 && original[1] === 0x50
      const { error } = await asServer.storage.from(ORIGINALS).upload(path, original, { contentType: isPng ? 'image/png' : photoType(original) === 'webp' ? 'image/webp' : 'image/jpeg', upsert: true })
      if (error) throw new Error(`Keeping the generated picture failed: ${error.message}`)
      try {
        return { large: await resized(path, photoSizes.large), thumb: await resized(path, photoSizes.thumb) }
      } finally {
        const { error: left } = await asServer.storage.from(ORIGINALS).remove([path])
        if (left) console.error('Removing the generated picture failed', left.message)
      }
    },
    async keepPhoto(request, size, bytes, type) {
      const path = `${request.businessId}/${request.productId}/${crypto.randomUUID()}-${size}.${type}`
      const { error } = await asServer.storage.from(BUCKET).upload(path, bytes, { contentType: type === 'webp' ? 'image/webp' : 'image/jpeg', upsert: false })
      if (error) throw new Error(`Keeping the photo failed: ${error.message}`)
      return path
    },
    async finish(requestId, photo) {
      const result = savedBy('Finishing the photo', await asServer.rpc('finish_product_photo', { p_request: requestId, p_large: photo.large, p_thumb: photo.thumb }))
      return z.object({ status: z.enum(['applied', 'ready']) }).parse(result).status
    },
    async fail(requestId) {
      savedBy('Failing the photo request', await asServer.rpc('fail_product_photo', { p_request: requestId, p_told: false }))
    },
    async removePhotos(paths) {
      await removeFiles(asServer, paths)
    },
    async untold() {
      const rows = rowsOf('the failed photo requests', untoldRows, await asServer.from('product_photo_requests').select('id, business_id, product_id, requested_by').eq('status', 'failed').is('told_at', null).order('created_at').limit(50))
      return rows.map((row) => ({ id: row.id, businessId: row.business_id, productId: row.product_id, requestedBy: row.requested_by }))
    },
    async notify(request, kind, applied) {
      const [person, product, host] = await Promise.all([
        asServer.from('memberships').select('language').eq('id', request.requestedBy).maybeSingle(),
        asServer.from('products').select('name_en, name_es').eq('id', request.productId).maybeSingle(),
        loadAppHost(asServer, request.businessId),
      ])
      const language: Language = person.data?.language === 'es' ? 'es' : 'en'
      const name = (language === 'es' ? product.data?.name_es : product.data?.name_en) ?? ''
      const words = photoNotice(kind, language, name, applied)
      const { error } = await asServer.from('notifications').upsert(
        {
          business_id: request.businessId,
          membership_id: request.requestedBy,
          event: kind,
          channel: 'in_app',
          language,
          payload: { ...words, ...(host ? { link: appLink(host, `/office/settings/products?product=${encodeURIComponent(request.productId)}`) } : {}) },
          dedupe_key: `photo:${request.id}:${kind}`,
          status: 'sent',
          sent_at: new Date().toISOString(),
        },
        { onConflict: 'dedupe_key', ignoreDuplicates: true },
      )
      if (error) throw new Error(`Telling of the photo failed: ${error.message}`)
      if (kind === 'photo_failed') await asServer.from('product_photo_requests').update({ told_at: new Date().toISOString() }).eq('id', request.id)
    },
  }
}
