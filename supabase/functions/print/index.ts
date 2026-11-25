/** Sends an issued invoice to one of the business's printers. Apart from the orders: the PDF library is large. */
import { createEmailSender } from '../_shared/adapters/emailSender.ts'
import { createPrintStore } from '../_shared/adapters/printStore.ts'
import { drawInvoice } from '../_shared/core/invoicePdf.ts'
import { serveUseCases } from '../_shared/server.ts'
import { printInvoice } from '../_shared/use-cases/printInvoice.ts'

serveUseCases('print', {
  printInvoice: (caller, input) =>
    printInvoice({ store: createPrintStore(caller), email: createEmailSender((name) => Deno.env.get(name)), draw: drawInvoice }, input),
})
