/**
 * Records that an invoice was signed, and what arrived. The images are kept privately first;
 * then everything else is saved in one step, which decides again whether the person may.
 * Then the invoice is drawn once more with its signature, beside the one issued.
 */

import type { InvoiceDelivery, InvoiceDocument } from '../core/invoicePdf.ts'
import { deliveryInput, photoInput, RefusedError } from '../core/orderInput.ts'
import type { Outcome } from '../core/signing.ts'
import { parsed } from './chefOrders.ts'

export interface Image {
  bytes: Uint8Array
  type: 'png' | 'jpg'
}

export interface DeliverySave {
  reference: string
  locationId: string
  submitKey: string
  outcome: Outcome
  checkMode?: string
  signerContactId?: string
  signerName?: string
  signaturePath?: string
  photoPath?: string
  useEarly: boolean
  signedAt: string
  items: { invoiceItemId: string; problem: string; deliveredQuantity: number; reason: string }[]
}

export interface DeliveryStore {
  /** The order's own folder for its images; undefined when the person cannot read the order. */
  folder(locationId: string, reference: string): Promise<string | undefined>
  /** The person's own name, when they are the client's: on their own device they sign as themselves, or as someone on the list. */
  clientName(locationId: string): Promise<string | undefined>
  keepImage(path: string, image: Image): Promise<void>
  removeImages(paths: string[]): Promise<void>
  /** Adds a photo to a delivery signed on paper that has none. */
  addPhoto(locationId: string, reference: string, path: string): Promise<void>
  /** Everything or nothing. Gives the record's id. */
  save(save: DeliverySave): Promise<string>
  /** The invoice with what was recorded on it; undefined once its signed copy is kept. */
  toDraw(deliveryId: string): Promise<{ document: InvoiceDocument; path: string } | undefined>
  keepSigned(deliveryId: string, path: string, pdf: Uint8Array): Promise<void>
}

/** A PNG or a JPG, by its first bytes: what the screen says it is does not count. */
export function imageFrom(base64: string): Image {
  let bytes: Uint8Array
  try {
    bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0))
  } catch {
    throw new RefusedError('invalid')
  }
  const starts = (...wanted: number[]) => wanted.every((byte, index) => bytes[index] === byte)
  if (starts(0x89, 0x50, 0x4e, 0x47)) return { bytes, type: 'png' }
  if (starts(0xff, 0xd8, 0xff)) return { bytes, type: 'jpg' }
  throw new RefusedError('invalid')
}

/** What the signed copy says beside the signature. Documents are in English. */
export function deliveryNote(outcome: Outcome, byClient: boolean): string | undefined {
  const said = { not_checked: 'Received, not checked', exceptions: 'Received with problems', signed_early: 'Signed before delivery', all_received: undefined, signed_on_paper: undefined }[outcome]
  // A signature on the business's own device is never taken for one on the client's.
  const where = byClient || outcome === 'signed_on_paper' ? undefined : "Signed on distributor's device"
  return [said, where].filter(Boolean).join('. ') || undefined
}

export interface SigningTools {
  store: DeliveryStore
  draw: (document: InvoiceDocument & { delivery?: InvoiceDelivery }) => Promise<Uint8Array>
  /** The signature is kept even when its copy cannot be drawn. */
  drawFailed: (error: unknown) => void
}

export async function recordDelivery({ store, draw, drawFailed }: SigningTools, input: unknown): Promise<{ reference: string }> {
  const { signature, photo, signer, ...said } = parsed(deliveryInput, input)
  const folder = await store.folder(said.locationId, said.reference)
  if (!folder) throw new RefusedError('not_allowed')

  // Never a name typed on the client's own device.
  const clientName = signer && 'name' in signer ? await store.clientName(said.locationId) : undefined

  const images = [
    ...(signature ? [{ name: 'signature', image: imageFrom(signature) }] : []),
    ...(photo ? [{ name: 'photo', image: imageFrom(photo) }] : []),
  ].map(({ name, image }) => ({ name, image, path: `${folder}/${said.submitKey}-${name}.${image.type}` }))
  const pathOf = (wanted: string) => images.find(({ name }) => name === wanted)?.path
  for (const { path, image } of images) await store.keepImage(path, image)

  let delivery: string
  try {
    delivery = await store.save({
      ...said,
      ...(signer && 'contactId' in signer ? { signerContactId: signer.contactId } : {}),
      ...(signer && 'name' in signer ? { signerName: clientName ?? signer.name } : {}),
      ...(pathOf('signature') ? { signaturePath: pathOf('signature') } : {}),
      ...(pathOf('photo') ? { photoPath: pathOf('photo') } : {}),
    })
  } catch (error) {
    // Refused: nothing points at them. After any other failure it may have been saved, so they stay.
    if (error instanceof RefusedError) await store.removeImages(images.map(({ path }) => path))
    throw error
  }

  try {
    const toDraw = await store.toDraw(delivery)
    if (toDraw) await store.keepSigned(delivery, toDraw.path, await draw(toDraw.document))
  } catch (error) {
    drawFailed(error)
  }
  return { reference: said.reference }
}

/** A photo of the signed paper, forgotten when the delivery was marked. Added once, never replaced. */
export async function addDeliveryPhoto(store: DeliveryStore, input: unknown): Promise<{ reference: string }> {
  const { reference, locationId, submitKey, photo } = parsed(photoInput, input)
  const folder = await store.folder(locationId, reference)
  if (!folder) throw new RefusedError('not_allowed')
  const image = imageFrom(photo)
  const path = `${folder}/${submitKey}-photo.${image.type}`
  await store.keepImage(path, image)
  try {
    await store.addPhoto(locationId, reference, path)
  } catch (error) {
    if (error instanceof RefusedError) await store.removeImages([path])
    throw error
  }
  return { reference }
}
