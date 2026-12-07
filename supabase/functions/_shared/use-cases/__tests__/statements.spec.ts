import { PDFDocument } from '@pdfme/pdf-lib'
import { beforeEach, describe, expect, it } from 'vitest'

import type { EmailSender, NotificationEmail } from '../../adapters/emailSender.ts'
import { RefusedError } from '../../core/orderInput.ts'
import type { StatementDocument } from '../../core/statementPdf.ts'
import { statementSections, statementTotals, type StatementLine } from '../../core/statements.ts'
import {
  buildStep,
  cancelStatement,
  DRAW_STEP,
  MOST_TRIES,
  type ClaimedSend,
  deliver,
  getStatement,
  listStatements,
  type OfficeStatementStore,
  prepareStatement,
  runStatementWorker,
  sendStatement,
  type StatementDesk,
} from '../statements.ts'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const statement = id(50)
const line = (n: number, owedCents: number): StatementLine => ({
  invoiceId: id(n),
  number: String(1000 + n),
  date: '2026-10-01',
  dueOn: '2026-10-31',
  locationId: id(90),
  locationName: 'Kitchen',
  totalCents: owedCents,
  paidCents: 0,
  owedCents,
  daysOverdue: 37,
  revision: 1,
})
const sections = statementSections([line(1, 1000), line(2, 2000)])
const document: StatementDocument = {
  language: 'en',
  business: { name: 'A distributor', address: ['1 Example Street'], email: 'office@example.com', phone: '' },
  client: 'A client',
  number: 1001,
  asOf: '2026-12-01',
  terms: 30,
  sections,
  totals: statementTotals(sections, 0),
  voided: [],
}

let calls: unknown[][]
let mayManage: boolean
let openingSet: boolean
let waiting: ClaimedSend[]
let pdfBytes: number
let byClock: boolean
let office: OfficeStatementStore
let desk: StatementDesk
let receipts: { id: string; email: string }[] = []
let creditNotices: { id: string; email: string }[] = []
let emails: { to: string; message: NotificationEmail }[]
let failFor: string | undefined
/** Imported invoices with no copy drawn yet; the tries begun without progress; whether the files are kept. */
let missing: string[]
let tries: number
let kept: boolean

const emailFor = async (): Promise<EmailSender> => ({
  sendSignInCode: async () => {},
  sendDocument: async () => {},
  sendNotification: async (to, message) => {
    if (to === failFor) throw new Error('bounced')
    emails.push({ to, message })
  },
})

async function onePagePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.addPage([600, 800])
  return doc.save()
}

beforeEach(() => {
  calls = []
  mayManage = true
  openingSet = true
  waiting = []
  pdfBytes = 50_000
  byClock = false
  emails = []
  failFor = undefined
  receipts = []
  creditNotices = []
  missing = []
  tries = 0
  kept = false
  office = {
    mayManage: async () => mayManage,
    openingBalanceSet: async () => openingSet,
    prepare: async (request) => {
      calls.push(['prepare', request])
      return request.clientId === id(2) ? { statementId: null } : { statementId: statement, number: 1001 }
    },
    cancel: async (...call) => void calls.push(['cancel', ...call]),
    requestSend: async (...call) => {
      calls.push(['requestSend', ...call])
      waiting = [
        { id: id(61), statementId: statement, businessId: id(70), email: 'ap@client.test' },
        { id: id(62), statementId: statement, businessId: id(70), email: 'office@example.com' },
      ]
      return 1
    },
    list: async (filter) => {
      calls.push(['list', filter])
      return []
    },
    get: async (statementId) => (statementId === statement ? ({ id: statement, ready: false } as never) : undefined),
  }
  desk = {
    withoutFiles: async () => (kept ? [] : [statement]),
    facts: async () => ({ businessId: id(70), document, attach: 'both', fileName: (kind) => `S-1001.${kind}` }),
    missingCopies: async (ids) => ids.filter((invoiceId) => missing.includes(invoiceId)),
    drawCopy: async (invoiceId) => {
      calls.push(['drawCopy', invoiceId])
      missing = missing.filter((each) => each !== invoiceId)
    },
    // Only the first invoice has a PDF here: the statement is the summary, the divider and its one page.
    invoicePdfs: async (ids) => new Map(ids.includes(id(1)) ? [[id(1), await onePagePdf()]] : []),
    countTry: async () => (tries += 1),
    madeProgress: async () => void (tries = 0),
    wakeAgain: async () => void calls.push(['wakeAgain']),
    keepFiles: async (statementId, files) => {
      kept = true
      calls.push(['keepFiles', statementId, files.pdf.name, files.csv?.name, (await PDFDocument.load(files.pdf.bytes)).getPageCount(), files.csv?.text.split('\r\n').length])
    },
    filesFailed: async (...call) => void calls.push(['filesFailed', ...call]),
    automaticCandidates: async () => [],
    sendAutomatically: async () => null,
    claim: async () => {
      const taken = waiting
      waiting = []
      return taken
    },
    message: async () => ({
      businessId: id(70),
      language: 'en',
      business: 'A distributor',
      client: 'A client',
      number: 1001,
      asOf: '2026-12-01',
      terms: 30,
      document,
      pdf: { fileName: 'S-1001.pdf', bytes: pdfBytes, attachUrl: 'https://files.test/attach', linkUrl: 'https://files.test/link' },
      sheetUrl: 'https://files.test/sheet',
    }),
    finish: async (sendId, problem) => {
      calls.push(['finish', sendId, problem])
      return sendId === id(62) ? { statementId: statement, businessId: id(70), round: 1, sent: problem === undefined && failFor === undefined, via: byClock ? 'system' : 'portal', request: id(80) } : null
    },
    dayOf: async () => ({ businessId: id(70), asOf: '2026-12-01', byClock, number: 1001, client: 'A client' }),
    clockDay: async () => ({ drafts: 2, withoutFiles: 0, sent: 2, waiting: 0 }),
    notify: async (businessId, kind, words, key, path) => void calls.push(['notify', kind, words('en').title, key, path]),
    claimReceipts: async () => {
      const taken = receipts
      receipts = []
      return taken
    },
    receiptFacts: async () => ({ businessId: id(70), kind: 'receipt', language: 'en', business: 'A distributor', client: 'A client', receivedOn: '2026-12-07', amountCents: 5000, method: 'check', reference: '77', invoices: ['1001'], creditCents: 0, owedCents: 0 }),
    finishReceipt: async (...call) => void calls.push(['finishReceipt', ...call]),
    claimCreditNotices: async () => {
      const taken = creditNotices
      creditNotices = []
      return taken
    },
    creditNoticeFacts: async () => ({
      businessId: id(70),
      kind: 'memo',
      language: 'en',
      business: 'A distributor',
      client: 'A client',
      location: 'Main kitchen',
      number: 'CM-1',
      issuedOn: '2026-12-07',
      invoice: '1001',
      invoiceDate: '2026-12-05',
      totalCents: 1200,
      lines: [{ description: 'Romaine', unit: 'case', quantity: 1000, reason: 'damaged', amountCents: 1200 }],
      invoiceOwedCents: 0,
      creditCents: 0,
    }),
    finishCreditNotice: async (...call) => void calls.push(['finishCreditNotice', ...call]),
  }
})

describe('preparing a statement', () => {
  it('prepares it and wakes the worker to build its files', async () => {
    expect(await prepareStatement(office, desk, { clientId: id(1), requestId: id(3) })).toEqual({ statementId: statement, number: 1001, ready: false })
    expect(calls).toContainEqual(['wakeAgain'])
    expect(calls.some(([call]) => call === 'keepFiles')).toBe(false)
  })

  it('says so when nothing is owed, and builds nothing', async () => {
    expect(await prepareStatement(office, desk, { clientId: id(2), requestId: id(3) })).toEqual({ statementId: null, nothingOwed: true })
    expect(calls.some(([call]) => call === 'wakeAgain' || call === 'keepFiles')).toBe(false)
  })

  it('is refused to someone who does not keep payments, and to a bad request', async () => {
    mayManage = false
    await expect(prepareStatement(office, desk, { clientId: id(1), requestId: id(3) })).rejects.toThrow(RefusedError)
    mayManage = true
    await expect(prepareStatement(office, desk, { clientId: 'x', requestId: id(3) })).rejects.toThrow(RefusedError)
    await expect(cancelStatement(office, { statementId: statement, reason: ' ' })).rejects.toThrow(RefusedError)
  })
})

describe('building a statement’s files', () => {
  it('puts the summary, the divider, each invoice kept and the spreadsheet together', async () => {
    expect(await buildStep(desk, statement)).toBe('built')
    // Summary, divider, and the one invoice with a PDF; the spreadsheet a heading and two rows.
    expect(calls).toContainEqual(['keepFiles', statement, 'S-1001.pdf', 'S-1001.csv', 3, 4])
  })

  it('draws the invoices never kept a batch a step, and puts the PDF together only after', async () => {
    const imported = Array.from({ length: DRAW_STEP + 3 }, (_, n) => id(200 + n))
    missing = [...imported]
    desk.facts = async () => ({ businessId: id(70), document: { ...document, sections: statementSections(imported.map((invoiceId, n) => ({ ...line(1, 100), invoiceId, number: String(n) }))) }, attach: 'both', fileName: (kind) => `S-1001.${kind}` })
    expect(await buildStep(desk, statement)).toBe('more')
    expect(calls.filter(([call]) => call === 'drawCopy')).toHaveLength(DRAW_STEP)
    expect(await buildStep(desk, statement)).toBe('more')
    expect(calls.filter(([call]) => call === 'drawCopy')).toHaveLength(imported.length)
    expect(missing).toEqual([])
    expect(await buildStep(desk, statement)).toBe('built')
    expect(tries).toBe(1)
  })

  it('gives up when steps keep beginning without progress, so the clock stops', async () => {
    tries = MOST_TRIES
    expect(await buildStep(desk, statement)).toBe('failed')
    expect(calls).toContainEqual(['filesFailed', statement, 'The files could not be built. Prepare it again, or ask for help.'])
  })

  it('keeps why when its files cannot be built', async () => {
    desk.invoicePdfs = async () => {
      throw new Error('storage down')
    }
    expect(await buildStep(desk, statement)).toBe('failed')
    expect(calls).toContainEqual(['filesFailed', statement, 'storage down'])
  })

  it('has no spreadsheet when the business sends the PDF only', async () => {
    desk.facts = async () => ({ businessId: id(70), document, attach: 'pdf', fileName: (kind) => `S-1001.${kind}` })
    await buildStep(desk, statement)
    expect(calls).toContainEqual(['keepFiles', statement, 'S-1001.pdf', undefined, 3, undefined])
  })
})

describe('sending a statement', () => {
  it('emails each address once, the PDF attached, the spreadsheet a button', async () => {
    expect(await sendStatement(office, desk, emailFor, { statementId: statement, requestId: id(4) })).toEqual({ statementId: statement, round: 1, sent: 2, failed: 0 })
    expect(emails.map((email) => email.to)).toEqual(['ap@client.test', 'office@example.com'])
    expect(emails[0]?.message).toMatchObject({ title: 'A distributor statement S-1001 · A client · December 2026', link: 'https://files.test/sheet', attachment: { url: 'https://files.test/attach', fileName: 'S-1001.pdf' } })
    expect(calls).toContainEqual(['finish', id(61), undefined])
  })

  it('links the PDF instead of attaching it when it is too large', async () => {
    pdfBytes = 11 * 1024 * 1024
    await sendStatement(office, desk, emailFor, { statementId: statement, requestId: id(4) })
    expect(emails[0]?.message.attachment).toBeUndefined()
    expect(emails[0]?.message.link).toBe('https://files.test/link')
  })

  it('records a failure for that address and tells the office', async () => {
    failFor = 'office@example.com'
    expect(await sendStatement(office, desk, emailFor, { statementId: statement, requestId: id(4) })).toMatchObject({ sent: 1, failed: 1 })
    expect(calls).toContainEqual(['finish', id(62), 'bounced'])
    expect(calls).toContainEqual(['notify', 'statement_failed', 'Statement S-1001 not sent', `statement_failed:${statement}:${id(80)}`, `/office/statements/${statement}`])
  })

  it('is refused until the business has set its opening balance', async () => {
    openingSet = false
    await expect(sendStatement(office, desk, emailFor, { statementId: statement, requestId: id(80) })).rejects.toMatchObject({ refusal: 'invalid' })
    expect(calls).toEqual([])
    expect(emails).toEqual([])
  })

  it('sends again only to addresses named, each one an email', async () => {
    await expect(sendStatement(office, desk, emailFor, { statementId: statement, to: ['nope'], requestId: id(4) })).rejects.toThrow(RefusedError)
    await sendStatement(office, desk, emailFor, { statementId: statement, to: ['lemon@client.test'], requestId: id(4) })
    expect(calls).toContainEqual(['requestSend', statement, ['lemon@client.test'], id(4)])
  })

  it('sends nothing when nothing is waiting', async () => {
    expect(await deliver(desk, emailFor)).toEqual({ sent: 0, failed: 0, settled: [] })
  })
})

describe('the clock', () => {
  it('takes one step a request and wakes itself again while files are left to build', async () => {
    missing = [id(2)]
    expect(await runStatementWorker({ desk, emailFor })).toMatchObject({ built: 0 })
    expect(calls).toContainEqual(['wakeAgain'])
    calls = []
    expect(await runStatementWorker({ desk, emailFor })).toMatchObject({ built: 1 })
    expect(calls).not.toContainEqual(['wakeAgain'])
  })

  it('builds what is missing and tells the office its statements are ready', async () => {
    byClock = true
    expect(await runStatementWorker({ desk, emailFor })).toMatchObject({ built: 1, sent: 0 })
    expect(calls).toContainEqual(['notify', 'statements_ready', 'Statements ready (2)', `statements_ready:${id(70)}:2026-12-01`, '/office/payments?view=statements'])
  })

  it('tells the office once the statements it sent by itself have all gone', async () => {
    byClock = true
    desk.withoutFiles = async () => []
    desk.automaticCandidates = async () => [statement]
    desk.sendAutomatically = async () => {
      waiting = [{ id: id(62), statementId: statement, businessId: id(70), email: 'office@example.com' }]
      return 1
    }
    expect(await runStatementWorker({ desk, emailFor })).toMatchObject({ sent: 1 })
    expect(calls).toContainEqual(['notify', 'statements_sent', 'Statements sent (2)', `statements_sent:${id(70)}:2026-12-01`, '/office/payments?view=statements'])
  })

  it('sends the payment receipts due with the business’s sender, and records each answer', async () => {
    desk.withoutFiles = async () => []
    receipts = [
      { id: id(90), email: 'ap@client.test' },
      { id: id(91), email: failFor = 'gone@client.test' },
    ]
    expect(await runStatementWorker({ desk, emailFor })).toMatchObject({ sent: 1, failed: 1 })
    expect(emails).toContainEqual({ to: 'ap@client.test', message: expect.objectContaining({ title: 'Payment received: $50.00 · A distributor' }) })
    expect(calls).toContainEqual(['finishReceipt', id(90), undefined])
    expect(calls).toContainEqual(['finishReceipt', id(91), 'bounced'])
  })

  it('sends the credit memo emails due with the business’s sender, and records each answer', async () => {
    desk.withoutFiles = async () => []
    creditNotices = [
      { id: id(92), email: 'ap@client.test' },
      { id: id(93), email: failFor = 'gone@client.test' },
    ]
    expect(await runStatementWorker({ desk, emailFor })).toMatchObject({ sent: 1, failed: 1 })
    expect(emails).toContainEqual({ to: 'ap@client.test', message: expect.objectContaining({ title: 'Credit memo CM-1: $12.00 · A distributor' }) })
    expect(calls).toContainEqual(['finishCreditNotice', id(92), undefined])
    expect(calls).toContainEqual(['finishCreditNotice', id(93), 'bounced'])
  })
})

describe('reading statements', () => {
  it('lists 50 unless asked, and finds one or refuses', async () => {
    await listStatements(office, {})
    expect(calls).toContainEqual(['list', { limit: 50 }])
    await expect(getStatement(office, { statementId: id(99) })).rejects.toThrow(RefusedError)
    await expect(getStatement(office, { statementId: statement })).resolves.toMatchObject({ id: statement })
  })
})
