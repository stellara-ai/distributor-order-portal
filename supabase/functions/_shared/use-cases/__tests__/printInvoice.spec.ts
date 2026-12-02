import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { EmailSender } from '../../adapters/emailSender.ts'

import { defaultInvoiceOptions } from '../../core/invoiceOptions.ts'
import { RefusedError } from '../../core/orderInput.ts'
import { printInvoice, type PrintStore } from '../printInvoice.ts'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const input = { reference: '1001', printerId: id(1), submitKey: id(2) }
const party = { name: 'A', address: [] }
const invoice = {
  id: 'invoice',
  businessId: 'lamo',
  locationId: 'kitchen',
  revision: 1,
  document: { options: defaultInvoiceOptions, business: { ...party, email: '', phone: '' }, number: '42', date: '2026-11-26', billTo: party, shipTo: party, lines: [] },
}

let store: PrintStore
let finished: unknown[][]
const sendDocument = vi.fn(async () => undefined)
const draw = vi.fn(async () => new Uint8Array([1]))
const emailFor = vi.fn<(businessId: string) => Promise<EmailSender>>(async () => ({ sendSignInCode: async () => undefined, sendDocument, sendNotification: async () => undefined }))
const print = (what: unknown = input) => printInvoice({ store, emailFor, draw }, what)
const refusal = (work: Promise<unknown>) => work.then(() => 'allowed', (error: unknown) => (error instanceof RefusedError ? error.refusal : error))

beforeEach(() => {
  vi.clearAllMocks()
  finished = []
  store = {
    invoice: async () => invoice,
    printer: async () => 'printer@example.com',
    start: async () => 'started',
    finish: async (...call) => void finished.push(call),
    link: async () => 'https://files/42.pdf',
  }
})

describe('sending an invoice to a printer', () => {
  it('sends the PDF the server draws, and records it', async () => {
    expect(await print()).toEqual({ status: 'sent' })
    expect(draw).toHaveBeenCalledWith(invoice.document)
    expect(emailFor).toHaveBeenCalledWith('lamo')
    expect(sendDocument).toHaveBeenCalledWith('printer@example.com', { subject: '42', fileName: '2026-11-26_42_A.pdf', url: 'https://files/42.pdf' })
    expect(finished).toEqual([[input.submitKey]])
  })

  it.each(['sending', 'sent'] as const)('sends nothing more when it is already %s', async (state) => {
    store.start = async () => state
    expect(await print()).toEqual({ status: state })
    expect(sendDocument).not.toHaveBeenCalled()
  })

  it('records a failure, so it can be tried again', async () => {
    sendDocument.mockRejectedValueOnce(new Error('The email provider did not accept the email (status 500).'))
    await expect(print()).rejects.toThrow('status 500')
    expect(finished).toEqual([[input.submitKey, 'The email provider did not accept the email (status 500).']])
  })

  it.each([
    ['an order with no issued invoice', () => (store.invoice = async () => undefined)],
    ["a printer that is not the business's", () => (store.printer = async () => undefined)],
  ])('refuses %s', async (_what, arrange) => {
    arrange()
    expect(await refusal(print())).toBe('not_allowed')
    expect(draw).not.toHaveBeenCalled()
  })

  it('refuses a press it cannot tell from another', async () => {
    expect(await refusal(print({ ...input, submitKey: 'again' }))).toBe('invalid')
  })
})
