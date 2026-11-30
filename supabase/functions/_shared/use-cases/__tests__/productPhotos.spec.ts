import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { photoNotice } from '../../core/photoNotices.ts'
import { answerProductPhoto, generateProductPhoto, type PhotoGeneration, type PhotoWorker, receiveGeneratedPhoto, sweepPhotoRequests } from '../productPhotos.ts'

const product = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'
const request = '3f1d2c4e-1111-4c51-9b8b-1f0e8f8f2a11'
const refusal = (failure: unknown) => (failure instanceof RefusedError ? failure.refusal : failure)

function office(overrides: Partial<PhotoGeneration> = {}): PhotoGeneration {
  return {
    product: vi.fn(async () => ({ name: 'HERB SAGE', unit: '1 LB CASE' })),
    request: vi.fn(async () => ({ id: request, started: true })),
    generator: vi.fn(async () => ({ endpoint: 'https://votel.test/hook', token: null })),
    ask: vi.fn(async () => undefined),
    fail: vi.fn(async () => undefined),
    answer: vi.fn(async () => ['biz/p/old-large.webp']),
    removePhotos: vi.fn(async () => undefined),
    ...overrides,
  }
}

describe('asking for a photo', () => {
  it('asks the generator with the product and the request, and answers at once', async () => {
    const store = office()
    expect(await generateProductPhoto(store, { productId: product })).toEqual({ requestId: request, started: true })
    expect(store.ask).toHaveBeenCalledWith({ endpoint: 'https://votel.test/hook', token: null }, expect.objectContaining({ request_id: request, product_name: 'HERB SAGE', payload: expect.objectContaining({ request_id: request }) }))
  })

  it('starts nothing new while one is on its way', async () => {
    const store = office({ request: vi.fn(async () => ({ id: request, started: false })) })
    expect(await generateProductPhoto(store, { productId: product })).toEqual({ requestId: request, started: false })
    expect(store.ask).not.toHaveBeenCalled()
  })

  it('fails the request and says so when the generator does not take it', async () => {
    const store = office({ ask: vi.fn(async () => Promise.reject(new Error('503'))) })
    expect(await generateProductPhoto(store, { productId: product }).catch(refusal)).toBe('failed')
    expect(store.fail).toHaveBeenCalledWith(request)
  })

  it('refuses a product not the business’s, or a business without a generator', async () => {
    expect(await generateProductPhoto(office({ product: vi.fn(async () => undefined) }), { productId: product }).catch(refusal)).toBe('not_allowed')
    expect(await generateProductPhoto(office({ generator: vi.fn(async () => undefined) }), { productId: product }).catch(refusal)).toBe('not_allowed')
  })

  it('keeps, discards or undoes, and removes the files no longer used', async () => {
    const store = office()
    await answerProductPhoto(store, { requestId: request, answer: 'undo' })
    expect(store.answer).toHaveBeenCalledWith(request, 'undo')
    expect(store.removePhotos).toHaveBeenCalledWith(['biz/p/old-large.webp'])
    expect(await answerProductPhoto(store, { requestId: request, answer: 'replace' }).catch(refusal)).toBe('invalid')
  })
})

const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])
function worker(overrides: Partial<PhotoWorker> = {}): PhotoWorker {
  return {
    waiting: vi.fn(async () => ({ businessId: 'biz', productId: product, requestedBy: 'm1' })),
    download: vi.fn(async () => new Uint8Array([1])),
    resize: vi.fn(async () => ({ large: { bytes: webp, type: 'webp' as const }, thumb: { bytes: webp, type: 'webp' as const } })),
    keepPhoto: vi.fn(async (_request, size: string) => `biz/${product}/x-${size}.webp`),
    finish: vi.fn(async () => 'applied' as const),
    fail: vi.fn(async () => undefined),
    removePhotos: vi.fn(async () => undefined),
    untold: vi.fn(async () => []),
    notify: vi.fn(async () => undefined),
    ...overrides,
  }
}
const answer = { request_id: request, image_url: 'https://media.votel.test/sage.png' }

describe('the generator’s answer', () => {
  it('keeps both sizes, takes them on the product, and tells whoever asked', async () => {
    const photos = worker()
    expect(await receiveGeneratedPhoto(photos, answer)).toBe('applied')
    expect(photos.finish).toHaveBeenCalledWith(request, { large: `biz/${product}/x-large.webp`, thumb: `biz/${product}/x-thumb.webp` })
    expect(photos.notify).toHaveBeenCalledWith(expect.objectContaining({ id: request }), 'photo_ready', true)
  })

  it('ignores an answer to no request still waiting, or one not well formed', async () => {
    const photos = worker({ waiting: vi.fn(async () => undefined) })
    expect(await receiveGeneratedPhoto(photos, answer)).toBe('ignored')
    expect(await receiveGeneratedPhoto(worker(), { request_id: request, image_url: 'http://plain.test/x.png' })).toBe('ignored')
    expect(await receiveGeneratedPhoto(worker(), { image_url: answer.image_url })).toBe('ignored')
    expect(photos.download).not.toHaveBeenCalled()
  })

  it('fails the request, removes what it kept, and tells whoever asked when the photo cannot be kept', async () => {
    const photos = worker({ finish: vi.fn(async () => Promise.reject(new RefusedError('closed'))) })
    expect(await receiveGeneratedPhoto(photos, answer)).toBe('failed')
    expect(photos.removePhotos).toHaveBeenCalledWith([`biz/${product}/x-large.webp`, `biz/${product}/x-thumb.webp`])
    expect(photos.fail).toHaveBeenCalledWith(request)
    expect(photos.notify).toHaveBeenCalledWith(expect.objectContaining({ id: request }), 'photo_failed', false)
  })

  it('tells each person whose request failed unnoticed', async () => {
    const failed = { id: request, businessId: 'biz', productId: product, requestedBy: 'm1' }
    const photos = worker({ untold: vi.fn(async () => [failed]) })
    expect(await sweepPhotoRequests(photos)).toBe(1)
    expect(photos.notify).toHaveBeenCalledWith(failed, 'photo_failed', false)
  })
})

describe('what the person is told', () => {
  it('says the photo is on the product, waits for Keep, or was not made, in their language', () => {
    expect(photoNotice('photo_ready', 'en', 'HERB SAGE', true)).toEqual({ title: 'Photo ready', body: 'HERB SAGE has its new photo. Open it to keep it or undo.' })
    expect(photoNotice('photo_ready', 'es', 'SALVIA', false).body).toBe('Hay una foto nueva de SALVIA. Ábrelo para dejarla o descartarla.')
    expect(photoNotice('photo_failed', 'es', 'SALVIA', false).title).toBe('No se hizo la foto')
  })
})
