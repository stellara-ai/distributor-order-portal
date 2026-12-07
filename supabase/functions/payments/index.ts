/** The payment use cases: recording, credit, reversing and the opening balance (payments-spec.md). */
import { createPaymentStore } from '../_shared/adapters/paymentStore.ts'
import { type Action, serveUseCases } from '../_shared/server.ts'
import {
  agingReport,
  applyCredit,
  clientBalance,
  findPayments,
  listOwedInvoices,
  type PaymentStore,
  recordPayment,
  reverseApplication,
  reversePayment,
  saveBillingContacts,
  setOpeningBalance,
} from '../_shared/use-cases/payments.ts'

const office = (run: (store: PaymentStore, input: unknown) => Promise<unknown>): Action => (caller, input) => run(createPaymentStore(caller), input)

serveUseCases('payments', {
  recordPayment: office(recordPayment),
  applyCredit: office(applyCredit),
  reversePayment: office(reversePayment),
  setOpeningBalance: office(setOpeningBalance),
  reverseApplication: office(reverseApplication),
  listOwedInvoices: office(listOwedInvoices),
  findPayments: office(findPayments),
  clientBalance: office(clientBalance),
  agingReport: office(agingReport),
  saveBillingContacts: office(saveBillingContacts),
})
