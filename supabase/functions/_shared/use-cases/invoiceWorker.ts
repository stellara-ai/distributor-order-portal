/**
 * What the clock does every minute: issues the invoices whose time to undo has passed, keeps
 * the PDF of each (and of each new revision), draws a voided one's copy stamped VOID, and sends
 * the automatic prints. The database decides what is ready and
 * that each happens once; one that fails waits for the next minute and stops no other.
 */

import type { EmailSender } from '../adapters/emailSender.ts'
import type { InvoiceDocument } from '../core/invoicePdf.ts'

export interface IssuedInvoice {
  id: string
  document: InvoiceDocument
}

export interface WorkerStore {
  /** Confirmations ready to be issued, the oldest first. */
  due(): Promise<string[]>
  /** False when there was nothing to issue any more. */
  issue(confirmation: string): Promise<boolean>
  /** Issued here and without their PDF. */
  withoutPdf(): Promise<string[]>
  read(invoiceId: string): Promise<IssuedInvoice>
  /** Kept once, and never replaced. */
  keepPdf(invoiceId: string, pdf: Uint8Array): Promise<void>
  /** Voided here and without their copy stamped VOID. */
  withoutVoidCopy(): Promise<string[]>
  /** The copy stamped VOID, kept once beside the one as issued. */
  keepVoidPdf(invoiceId: string, pdf: Uint8Array): Promise<void>
  /** The automatic prints to send now; no other run gets the same ones. */
  claimPrints(): Promise<{ submitKey: string; invoiceId: string; email: string }[]>
  /** A link to the kept PDF that soon ends. */
  link(invoiceId: string): Promise<{ businessId: string; number: string; fileName: string; url: string }>
  finishPrint(submitKey: string, problem?: string): Promise<void>
}

export interface WorkerResult {
  issued: number
  kept: number
  printed: number
  /** What failed, by step, with the error's own words: never a name or an address. */
  problems: string[]
}

export async function runInvoiceWorker({ store, emailFor, draw }: { store: WorkerStore; emailFor: (businessId: string) => Promise<EmailSender>; draw: (document: InvoiceDocument) => Promise<Uint8Array> }): Promise<WorkerResult> {
  const result: WorkerResult = { issued: 0, kept: 0, printed: 0, problems: [] }
  const step = async (name: string, work: () => Promise<void>) => {
    try {
      await work()
    } catch (error) {
      result.problems.push(`${name}: ${error instanceof Error ? error.message : 'unknown'}`)
    }
  }

  await step('due', async () => {
    for (const confirmation of await store.due()) {
      await step('issue', async () => {
        if (await store.issue(confirmation)) result.issued += 1
      })
    }
  })
  await step('pdfs', async () => {
    for (const invoice of await store.withoutPdf()) {
      await step('pdf', async () => {
        await store.keepPdf(invoice, await draw((await store.read(invoice)).document))
        result.kept += 1
      })
    }
  })
  await step('void copies', async () => {
    for (const invoice of await store.withoutVoidCopy()) {
      await step('void copy', async () => {
        await store.keepVoidPdf(invoice, await draw((await store.read(invoice)).document))
        result.kept += 1
      })
    }
  })
  await step('prints', async () => {
    for (const { submitKey, invoiceId, email: to } of await store.claimPrints()) {
      await step('print', async () => {
        try {
          const { businessId, number, fileName, url } = await store.link(invoiceId)
          await (await emailFor(businessId)).sendDocument(to, { subject: number, fileName, url })
        } catch (error) {
          await store.finishPrint(submitKey, error instanceof Error ? error.message : 'unknown')
          throw error
        }
        await store.finishPrint(submitKey)
        result.printed += 1
      })
    }
  })
  return result
}
