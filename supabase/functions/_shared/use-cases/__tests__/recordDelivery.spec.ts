import { beforeEach, describe, expect, it, vi } from 'vitest'

import { defaultInvoiceOptions } from '../../core/invoiceOptions.ts'
import { RefusedError } from '../../core/orderInput.ts'
import { lineProblems, maySign } from '../../core/signing.ts'
import { addDeliveryPhoto, deliveryNote, type DeliverySave, type DeliveryStore, recordDelivery } from '../recordDelivery.ts'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const png = btoa(String.fromCharCode(0x89, 0x50, 0x4e, 0x47, 1, 2))
const input = { reference: '1001', locationId: id(1), submitKey: id(2), outcome: 'all_received', checkMode: 'skipped', signer: { name: ' Rosa ' }, signature: png, useEarly: false, signedAt: '2026-11-26T15:00:00Z', items: [] }
const party = { name: 'A', address: [] }
const document = { options: defaultInvoiceOptions, business: { ...party, email: '', phone: '' }, number: '1', date: '2026-11-26', billTo: party, shipTo: party, lines: [] }

let store: DeliveryStore
let saves: DeliverySave[]
const keepImage = vi.fn(async () => undefined)
const removeImages = vi.fn(async () => undefined)
const keepSigned = vi.fn(async () => undefined)
const draw = vi.fn(async () => new Uint8Array([1]))
const drawFailed = vi.fn()
const record = (what: unknown = input) => recordDelivery({ store, draw, drawFailed }, what)
const refusal = (work: Promise<unknown>) => work.then(() => 'allowed', (error: unknown) => (error instanceof RefusedError ? error.refusal : error))

beforeEach(() => {
  vi.clearAllMocks()
  saves = []
  store = {
    folder: async () => 'b/l/o',
    clientName: async () => undefined,
    addPhoto: async () => undefined,
    keepImage,
    removeImages,
    save: async (save) => (saves.push(save), 'delivery'),
    toDraw: async () => ({ document, path: 'signed.pdf' }),
    keepSigned,
  }
})

describe('signing an invoice', () => {
  it('keeps the signature, saves who signed, and keeps a signed copy', async () => {
    expect(await record()).toEqual({ reference: '1001' })
    expect(keepImage).toHaveBeenCalledWith(`b/l/o/${id(2)}-signature.png`, expect.objectContaining({ type: 'png' }))
    expect(saves[0]).toMatchObject({ signerName: 'Rosa', signaturePath: `b/l/o/${id(2)}-signature.png`, outcome: 'all_received' })
    expect(keepSigned).toHaveBeenCalledWith('delivery', 'signed.pdf', expect.any(Uint8Array))
  })

  it('is signed by the person signed in on the client’s own device, or someone on the list, never a typed name', async () => {
    store.clientName = async () => 'Ana Ruiz'
    await record({ ...input, signer: { name: 'Someone Else' } })
    await record({ ...input, signer: { contactId: id(7) } })
    expect(saves[0]).toMatchObject({ signerName: 'Ana Ruiz' })
    expect(saves[1]).toMatchObject({ signerContactId: id(7) })
    expect(saves[1]).not.toHaveProperty('signerName')
  })

  it('says on the invoice when it was on the distributor’s device', () => {
    expect(deliveryNote('all_received', true)).toBeUndefined()
    expect(deliveryNote('all_received', false)).toBe("Signed on distributor's device")
    expect(deliveryNote('exceptions', false)).toBe("Received with problems. Signed on distributor's device")
    expect(deliveryNote('signed_on_paper', false)).toBeUndefined()
  })

  it('is kept even when its copy cannot be drawn', async () => {
    draw.mockRejectedValueOnce(new Error('too many lines'))
    expect(await record()).toEqual({ reference: '1001' })
    expect(drawFailed).toHaveBeenCalledTimes(1)
  })

  it('leaves no image behind when it is refused, and keeps it when the answer was lost', async () => {
    store.save = async () => {
      throw new RefusedError('closed')
    }
    expect(await refusal(record())).toBe('closed')
    expect(removeImages).toHaveBeenCalledTimes(1)
    store.save = async () => {
      throw new Error('network')
    }
    await expect(record()).rejects.toThrow('network')
    expect(removeImages).toHaveBeenCalledTimes(1)
  })

  it('needs no signature on paper, nor under the one already given', async () => {
    const without = { ...input, signature: undefined, signer: undefined }
    await record({ ...without, outcome: 'signed_on_paper' })
    await record({ ...without, useEarly: true })
    expect(saves).toHaveLength(2)
    expect(saves[0]).not.toHaveProperty('signaturePath')
  })

  it.each([
    ['no signature', { signature: undefined }],
    ['nobody signing', { signer: undefined }],
    ['something that is not an image', { signature: btoa('<svg>') }],
    ['problems without a line', { outcome: 'exceptions' }],
    ['a line without problems', { items: [{ invoiceItemId: id(9), problem: 'short', deliveredQuantity: 0, reason: '' }] }],
    ['a line twice', { outcome: 'exceptions', items: [1, 2].map(() => ({ invoiceItemId: id(9), problem: 'refused', deliveredQuantity: 0, reason: '' })) }],
  ])('refuses %s', async (_what, changes) => {
    expect(await refusal(record({ ...input, ...changes }))).toBe('invalid')
    expect(saves).toEqual([])
  })

  it('refuses an order the person cannot read', async () => {
    store.folder = async () => undefined
    expect(await refusal(record())).toBe('not_allowed')
    expect(keepImage).not.toHaveBeenCalled()
  })
})

describe('a forgotten photo', () => {
  const photo = { reference: '1001', locationId: id(1), submitKey: id(2), photo: btoa(String.fromCharCode(0xff, 0xd8, 0xff, 1)) }

  it('is kept in the order’s own folder, then added', async () => {
    const addPhoto = vi.fn(async () => undefined)
    store.addPhoto = addPhoto
    await addDeliveryPhoto(store, photo)
    expect(addPhoto).toHaveBeenCalledWith(id(1), '1001', `b/l/o/${id(2)}-photo.jpg`)
  })

  it('leaves nothing behind when there is one already', async () => {
    store.addPhoto = async () => {
      throw new RefusedError('closed')
    }
    expect(await refusal(addDeliveryPhoto(store, photo))).toBe('closed')
    expect(removeImages).toHaveBeenCalledWith([`b/l/o/${id(2)}-photo.jpg`])
  })

  it('refuses what is not an image', async () => {
    expect(await refusal(addDeliveryPhoto(store, { ...photo, photo: btoa('no') }))).toBe('invalid')
  })
})

describe('what may be signed', () => {
  const order = { status: 'confirmed' as const, issued: true, deliveryDate: '2026-11-27', signedEarly: false }
  const client = { role: 'client' as const, clientSigning: true, today: '2026-11-26' }

  it.each([
    ['the office, any day', order, { ...client, role: 'staff' as const, clientSigning: false }, 'arrival'],
    ['a client before its day', order, client, 'early'],
    ['a client who already did', { ...order, signedEarly: true }, client, 'nothing'],
    ['a client on its day', order, { ...client, today: '2026-11-27' }, 'arrival'],
    ['a client where clients do not sign', order, { ...client, clientSigning: false }, 'nothing'],
    ['nothing issued', { ...order, issued: false }, { ...client, role: 'staff' as const }, 'nothing'],
    ['already delivered', { ...order, status: 'delivered' as const }, { ...client, role: 'staff' as const }, 'nothing'],
  ])('by %s', (_who, what, by, wanted) => expect(maySign(what, by)).toBe(wanted))

  it('counts only the lines that did not arrive', () => {
    const lines = [{ id: 'a', quantity: 2000 }, { id: 'b', quantity: 1000 }]
    const marks = { a: { problem: 'short' as const, delivered: 500, reason: ' back order ' }, b: { problem: 'damaged' as const, delivered: 700, reason: '' } }
    expect(lineProblems(lines, new Set(['b']), marks)).toEqual([{ invoiceItemId: 'a', problem: 'short', deliveredQuantity: 500, reason: 'back order' }])
    expect(lineProblems(lines, new Set(['a']), marks)[0]).toMatchObject({ invoiceItemId: 'b', deliveredQuantity: 0 })
  })
})
