import { inject, type InjectionKey, provide } from 'vue'

import { invoiceLinkById } from './api/invoiceLink'

/** Opens one invoice in a new tab; resolves to whether it could. */
export type InvoiceOpener = (invoiceId: string) => Promise<boolean>

const key: InjectionKey<InvoiceOpener> = Symbol('invoice opener')

/**
 * The history's invoice numbers open their invoice. The tab opens at the tap, as browsers allow only
 * then, and is sent to the PDF once its link is made; closed again when there is none to show.
 */
async function openInvoice(invoiceId: string): Promise<boolean> {
  const tab = window.open('', '_blank')
  try {
    const url = await invoiceLinkById(invoiceId)
    if (!url) throw new Error('The invoice has no PDF yet')
    if (tab) tab.location.href = url
    else window.location.assign(url)
    return true
  } catch (error) {
    console.error('Opening the invoice failed', error)
    tab?.close()
    return false
  }
}

/** Once, at the app's root; the demo, with no invoices kept, leaves it out and the numbers stay plain. */
export function provideInvoiceOpener() {
  provide(key, openInvoice)
}

export function useInvoiceOpener(): InvoiceOpener | undefined {
  return inject(key, undefined)
}
