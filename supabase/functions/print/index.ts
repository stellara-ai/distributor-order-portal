/** Sends an issued invoice to one of the business's printers. Apart from the orders: the PDF library is large. */
import { createBusinessEmailSenders } from '../_shared/adapters/emailSender.ts'
import { loadBusinessEmail } from '../_shared/adapters/messagingStore.ts'
import { createPrintStore } from '../_shared/adapters/printStore.ts'
import { drawInvoice } from '../_shared/core/invoicePdf.ts'
import { serveUseCases } from '../_shared/server.ts'
import { printInvoice } from '../_shared/use-cases/printInvoice.ts'

serveUseCases('print', {
  printInvoice: (caller, input) =>
    printInvoice({
      store: createPrintStore(caller),
      // The business's own sender and key, read with the server's key; else the project's.
      emailFor: (businessId) => createBusinessEmailSenders((id) => loadBusinessEmail(caller.asServer, id), (name) => Deno.env.get(name)).forBusiness(businessId),
      draw: drawInvoice,
    }, input),
})
