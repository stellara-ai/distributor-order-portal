/** Signing invoices. Apart from the orders: the PDF library is large. */
import { createDeliveryStore } from '../_shared/adapters/deliveryStore.ts'
import { drawInvoice } from '../_shared/core/invoicePdf.ts'
import { serveUseCases } from '../_shared/server.ts'
import { recordDelivery } from '../_shared/use-cases/recordDelivery.ts'

serveUseCases('signing', {
  recordDelivery: (caller, input) =>
    recordDelivery(
      {
        store: createDeliveryStore(caller),
        draw: drawInvoice,
        drawFailed: (error) => console.error(`signing: the signed copy could not be drawn: ${error instanceof Error ? error.message : 'unknown'}`),
      },
      input,
    ),
})
