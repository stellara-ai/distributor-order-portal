/**
 * Generating product photos, without anyone waiting (decided 2026-11-30). The office asks; the
 * business's photo generator (a Votel workflow) answers about two minutes later at the photos
 * function; the photo is kept in its two sizes, taken at once by a product without one, and the
 * person who asked is notified. An AI agent asks the same way ("make photos for the products
 * without one") and is told the same way.
 */
import * as z from 'zod'

import { RefusedError } from '../core/orderInput.ts'
import { generatorRequest, type PhotoNotice } from '../core/photoNotices.ts'
import { photoMaxBytes, photoSizes, type PhotoType } from '../core/products.ts'
import { parsed } from './chefOrders.ts'

export interface Generator {
  endpoint: string
  token: string | null
}

/** What the office's side needs. */
export interface PhotoGeneration {
  product(productId: string): Promise<{ name: string; unit: string } | undefined>
  /** Records the press; one already on its way is given back, not started again. */
  request(productId: string): Promise<{ id: string; started: boolean }>
  generator(): Promise<Generator | undefined>
  /** Asks the generator; throws when it does not take the request. */
  ask(generator: Generator, body: unknown): Promise<void>
  fail(requestId: string): Promise<void>
  /** Keep, Discard or Undo; gives the photo files no longer used. */
  answer(requestId: string, answer: Answer): Promise<string[]>
  removePhotos(paths: string[]): Promise<void>
}

export type Answer = 'keep' | 'discard' | 'undo'

const id = z.uuid()
const generateInput = z.object({ productId: id })
const answerInput = z.object({ requestId: id, answer: z.enum(['keep', 'discard', 'undo']) })

/** Asks for a photo of the product. Gives the request at once; the photo comes later. */
export async function generateProductPhoto(store: PhotoGeneration, raw: unknown): Promise<{ requestId: string; started: boolean }> {
  const { productId } = parsed(generateInput, raw)
  const product = await store.product(productId)
  if (!product) throw new RefusedError('not_allowed')
  const generator = await store.generator()
  if (!generator) throw new RefusedError('not_allowed')
  const request = await store.request(productId)
  if (!request.started) return { requestId: request.id, started: false }
  try {
    await store.ask(generator, generatorRequest(request.id, product))
  } catch (failure) {
    await store.fail(request.id)
    console.error('Asking the photo generator failed', failure instanceof Error ? failure.message : failure)
    throw new RefusedError('failed')
  }
  return { requestId: request.id, started: true }
}

/** Keeps a generated photo that waits, discards it, or undoes one taken at once. */
export async function answerProductPhoto(store: PhotoGeneration, raw: unknown): Promise<{ requestId: string }> {
  const { requestId, answer } = parsed(answerInput, raw)
  await store.removePhotos(await store.answer(requestId, answer))
  return { requestId }
}

// ---------------------------------------------------------------------------
// The generator's answer, and requests that never got one
// ---------------------------------------------------------------------------

export interface WaitingRequest {
  businessId: string
  productId: string
  requestedBy: string
}

/** What the photos function needs; it acts for no person. */
export interface PhotoWorker {
  /** A request still waiting within its time; undefined for any other. */
  waiting(requestId: string): Promise<WaitingRequest | undefined>
  /** The generated picture, from where the generator put it. */
  download(url: string): Promise<Uint8Array>
  /** Keeps the picture as it came and gives it back square at a size, as the server's storage resizes it. */
  resize(request: WaitingRequest & { id: string }, original: Uint8Array): Promise<Record<keyof typeof photoSizes, { bytes: Uint8Array; type: PhotoType }>>
  keepPhoto(request: WaitingRequest, size: keyof typeof photoSizes, bytes: Uint8Array, type: PhotoType): Promise<string>
  finish(requestId: string, photo: { large: string; thumb: string }): Promise<'applied' | 'ready'>
  /** Fails a request in the background, for the person to be told. */
  fail(requestId: string): Promise<void>
  removePhotos(paths: string[]): Promise<void>
  /** Requests that failed and nobody was told of yet. */
  untold(): Promise<(WaitingRequest & { id: string })[]>
  notify(request: WaitingRequest & { id: string }, kind: PhotoNotice, applied: boolean): Promise<void>
}

const callbackInput = z.object({ request_id: id, image_url: z.url({ protocol: /^https$/ }) })

/**
 * The generator's answer. Anything that is not an answer to a request still waiting is ignored, so
 * a repeated or forged call changes nothing. A photo that cannot be kept fails the request, and the
 * person is told.
 */
export async function receiveGeneratedPhoto(worker: PhotoWorker, raw: unknown): Promise<'applied' | 'ready' | 'ignored' | 'failed'> {
  const answer = callbackInput.safeParse(raw)
  if (!answer.success) return 'ignored'
  const request = await worker.waiting(answer.data.request_id)
  if (!request) return 'ignored'
  const asked = { ...request, id: answer.data.request_id }
  const kept: string[] = []
  try {
    const sizes = await worker.resize(asked, await worker.download(answer.data.image_url))
    for (const size of ['large', 'thumb'] as const) if (sizes[size].bytes.byteLength > photoMaxBytes[size]) throw new Error(`The ${size} photo is too heavy`)
    kept.push(await worker.keepPhoto(request, 'large', sizes.large.bytes, sizes.large.type))
    kept.push(await worker.keepPhoto(request, 'thumb', sizes.thumb.bytes, sizes.thumb.type))
    const [large = '', thumb = ''] = kept
    const outcome = await worker.finish(asked.id, { large, thumb })
    await worker.notify(asked, 'photo_ready', outcome === 'applied')
    return outcome
  } catch (failure) {
    console.error('Keeping the generated photo failed', failure instanceof Error ? failure.message : failure)
    await worker.removePhotos(kept)
    await worker.fail(asked.id)
    await worker.notify(asked, 'photo_failed', false)
    return 'failed'
  }
}

/** Tells each person whose request failed without them knowing. Gives how many. */
export async function sweepPhotoRequests(worker: PhotoWorker): Promise<number> {
  const failed = await worker.untold()
  for (const request of failed) await worker.notify(request, 'photo_failed', false)
  return failed.length
}
