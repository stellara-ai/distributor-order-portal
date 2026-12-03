import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { EmailSender } from '../../adapters/emailSender.ts'

import { defaultInvoiceOptions } from '../../core/invoiceOptions.ts'
import { runInvoiceWorker, type WorkerStore } from '../invoiceWorker.ts'

const party = { name: 'A', address: [] }
const document = { options: defaultInvoiceOptions, business: { ...party, email: '', phone: '' }, number: '1', date: '2026-11-26', billTo: party, shipTo: party, lines: [] }

let store: WorkerStore
let finished: unknown[][]
const sendDocument = vi.fn(async () => undefined)
const draw = vi.fn(async () => new Uint8Array([1]))
const keepPdf = vi.fn(async () => undefined)
const emailFor = vi.fn<(businessId: string) => Promise<EmailSender>>(async () => ({ sendSignInCode: async () => undefined, sendDocument, sendNotification: async () => undefined }))
const run = () => runInvoiceWorker({ store, emailFor, draw })

beforeEach(() => {
  vi.resetAllMocks()
  draw.mockResolvedValue(new Uint8Array([1]))
  emailFor.mockImplementation(async () => ({ sendSignInCode: async () => undefined, sendDocument, sendNotification: async () => undefined }))
  finished = []
  store = {
    due: async () => [],
    issue: async () => true,
    withoutPdf: async () => [],
    read: async (id) => ({ id, document }),
    keepPdf,
    withoutVoidCopy: async () => [],
    keepVoidPdf: async () => undefined,
    claimPrints: async () => [],
    link: async () => ({ businessId: 'lamo', number: '1', fileName: '2026-11-26_1_A.pdf', url: 'https://files/1.pdf' }),
    finishPrint: async (...call) => void finished.push(call),
  }
})

describe('the invoice worker', () => {
  it('does nothing when nothing is due', async () => {
    expect(await run()).toEqual({ issued: 0, kept: 0, printed: 0, problems: [] })
  })

  it('issues, keeps the PDF and prints, in that order', async () => {
    const order: string[] = []
    store.due = async () => ['c1']
    store.issue = async () => order.push('issue') > 0
    store.withoutPdf = async () => (order.push('pdf'), ['i1'])
    store.claimPrints = async () => (order.push('print'), [{ submitKey: 'k', invoiceId: 'i1', email: 'printer@example.com' }])
    expect(await run()).toEqual({ issued: 1, kept: 1, printed: 1, problems: [] })
    expect(order).toEqual(['issue', 'pdf', 'print'])
    expect(emailFor).toHaveBeenCalledWith('lamo')
    expect(sendDocument).toHaveBeenCalledWith('printer@example.com', { subject: '1', fileName: '2026-11-26_1_A.pdf', url: 'https://files/1.pdf' })
    expect(finished).toEqual([['k']])
  })

  it("draws a voided invoice's copy stamped VOID and keeps it apart", async () => {
    const kept: string[] = []
    store.withoutVoidCopy = async () => ['v1']
    store.keepVoidPdf = async (id) => void kept.push(id)
    expect((await run()).kept).toBe(1)
    expect(kept).toEqual(['v1'])
    expect(keepPdf).not.toHaveBeenCalled()
  })

  it('does not count one that another run issued, or that was undone', async () => {
    store.due = async () => ['c1']
    store.issue = async () => false
    expect((await run()).issued).toBe(0)
  })

  it('lets one failure stop no other', async () => {
    store.due = async () => ['bad', 'good']
    store.issue = async (confirmation) => {
      if (confirmation === 'bad') throw new Error('Issuing the invoice failed: 40001')
      return true
    }
    store.withoutPdf = async () => ['bad', 'good']
    draw.mockRejectedValueOnce(new Error('too many lines'))
    expect(await run()).toEqual({ issued: 1, kept: 1, printed: 0, problems: ['issue: Issuing the invoice failed: 40001', 'pdf: too many lines'] })
    expect(keepPdf).toHaveBeenCalledTimes(1)
  })

  it('records a print that was not accepted, to try again', async () => {
    store.claimPrints = async () => [{ submitKey: 'k', invoiceId: 'i1', email: 'printer@example.com' }]
    sendDocument.mockRejectedValueOnce(new Error('The email provider did not accept the email (status 500).'))
    expect((await run()).printed).toBe(0)
    expect(finished).toEqual([['k', 'The email provider did not accept the email (status 500).']])
  })
})
