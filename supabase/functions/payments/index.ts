/** The payment use cases: recording, credit, reversing, the opening balance, statements (payments-spec.md) and credit memos. */
import { createCreditMemoStore } from '../_shared/adapters/creditMemoStore.ts'
import { businessEmailSenders } from '../_shared/adapters/messagingStore.ts'
import { createPaymentStore } from '../_shared/adapters/paymentStore.ts'
import { createOfficeStatementStore, createStatementDesk } from '../_shared/adapters/statementStore.ts'
import { type Action, serveUseCases } from '../_shared/server.ts'
import { creditMemos, issueCreditMemo, voidCreditMemo } from '../_shared/use-cases/creditMemos.ts'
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
  openingBalanceState,
  previewOpeningBalance,
  setOpeningBalance,
} from '../_shared/use-cases/payments.ts'
import { cancelStatement, getStatement, listStatements, prepareStatement, sendStatement } from '../_shared/use-cases/statements.ts'

const office = (run: (store: PaymentStore, input: unknown) => Promise<unknown>): Action => (caller, input) => run(createPaymentStore(caller), input)

const memos = createCreditMemoStore
const statements = createOfficeStatementStore
const emails = (caller: Parameters<Action>[0]) => businessEmailSenders(caller.asServer, (name) => Deno.env.get(name)).forBusiness

serveUseCases('payments', {
  recordPayment: office(recordPayment),
  applyCredit: office(applyCredit),
  reversePayment: office(reversePayment),
  setOpeningBalance: office(setOpeningBalance),
  openingBalance: office((store) => openingBalanceState(store)),
  previewOpeningBalance: office(previewOpeningBalance),
  reverseApplication: office(reverseApplication),
  listOwedInvoices: office(listOwedInvoices),
  findPayments: office(findPayments),
  clientBalance: office(clientBalance),
  agingReport: office(agingReport),
  saveBillingContacts: office(saveBillingContacts),
  prepareStatement: (caller, input) => prepareStatement(statements(caller), createStatementDesk(caller.asServer), input),
  cancelStatement: (caller, input) => cancelStatement(statements(caller), input),
  sendStatement: (caller, input) => sendStatement(statements(caller), createStatementDesk(caller.asServer), emails(caller), input),
  listStatements: (caller, input) => listStatements(statements(caller), input),
  getStatement: (caller, input) => getStatement(statements(caller), input),
  creditMemos: (caller, input) => creditMemos(memos(caller), input),
  issueCreditMemo: (caller, input) => issueCreditMemo(memos(caller), input),
  voidCreditMemo: (caller, input) => voidCreditMemo(memos(caller), input),
})
