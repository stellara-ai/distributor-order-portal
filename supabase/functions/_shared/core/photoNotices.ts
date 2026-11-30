/**
 * Generating a product photo: what is sent to the business's photo generator, how long it may
 * take, and what the person who asked is told when it is ready or could not be made, in their
 * language. Pure, no I/O.
 */
import type { Language } from './notifications.ts'

/** A request not answered within this long fails, and says so. */
export const photoWaitMinutes = 5

/**
 * What the generator workflow reads. The same keys are sent at the top level and under `payload`,
 * since a Votel webhook trigger may read the body either way (to be settled from a real run).
 */
export function generatorRequest(requestId: string, product: { name: string; unit: string }) {
  const fields = { request_id: requestId, product_name: product.name, product_unit: product.unit }
  return { ...fields, payload: fields }
}

export type PhotoNotice = 'photo_ready' | 'photo_failed'

const words: Record<Language, { ready: string; applied: string; waiting: string; failed: string; failedBody: string }> = {
  en: {
    ready: 'Photo ready',
    applied: '{product} has its new photo. Open it to keep it or undo.',
    waiting: 'A new photo of {product} is ready. Open it to keep or discard it.',
    failed: 'Photo not made',
    failedBody: 'A photo of {product} could not be made. Try again.',
  },
  es: {
    ready: 'Foto lista',
    applied: '{product} tiene foto nueva. Ábrelo para dejarla o deshacer.',
    waiting: 'Hay una foto nueva de {product}. Ábrelo para dejarla o descartarla.',
    failed: 'No se hizo la foto',
    failedBody: 'No se pudo hacer la foto de {product}. Inténtalo de nuevo.',
  },
}

/** The notice's title and line, for a photo taken at once, one waiting for Keep, or one not made. */
export function photoNotice(kind: PhotoNotice, language: Language, product: string, applied: boolean): { title: string; body: string } {
  const said = words[language]
  const body = kind === 'photo_failed' ? said.failedBody : applied ? said.applied : said.waiting
  return { title: kind === 'photo_failed' ? said.failed : said.ready, body: body.replace('{product}', product) }
}
