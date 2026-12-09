import type { ClientFeaturesChange } from '../model/settings'
import type { HistoryRecord } from '@/shared/orderHistory'
import { inject, type InjectionKey } from 'vue'

import type { AddressCheck, AddressSuggestion, CheckedAddress, LookupAnswer } from '@core/address'
import type { DeliveryTimeSetting } from '@core/delivery'
import type { CorrectionMethod } from '@core/order'
import type { IsoDate } from '@core/ordering'
import type { OrderSearch } from '@core/orderSearch'
import type { ExportHeadings, OrderHeadings } from '@core/invoiceExport'
import type { PriceListDetail, PriceListSummary } from '@core/priceLists'
import type { ClientSettings } from '@core/clientSettings'
import type { EventChange, EventLevelView, EventPlace } from '@core/events'
import type { SigningChoices } from '@core/signing'
import type { PhotoRequest, ProductBook, ProductValues } from '@core/products'
import type { SiteBrand } from '@core/brandFromSite'
import type { BrandImage } from '@core/settings'
import type { CreditableInvoice, IssueCreditMemoInput } from '@core/creditMemos'

import type { Catalog } from '@/shared/catalogTypes'
import type { Member, MemberChange, NewMember, OfficeSettings, PrinterEdit, PrinterEntry, SettingEdit } from '../model/settings'
import type { OfficeOrder, OfficeSession, ReasonPick } from '../model'
import type { OfficeInvoice } from '../model/invoice'
import type { OfficeLineEdit, OfficeNewLine } from '../model/lines'
import type { Printer, PrintProblem } from '../model/printing'
import type { ClientChange, ClientDetail, ClientSummary } from '../model/clients'
import type { RoleChange, RoleEntry } from '../model/roles'
import type { RouteBook, RouteChange } from '../model/routes'
import type { SavedView, SavedViewChange } from '../model/savedViews'
import type { ExportTarget } from '../model/exports'
import type { AgingReport, BillingContact, BillingContactDraft, ClientBalance, ClientOwed, ClientPaymentsChange, OpeningBalanceDone, OpeningBalancePreview, OpeningBalanceSet, PaymentFilter, PaymentRecord, PreparedStatement, RecordPaymentInput, ReverseKind, StatementDetail, StatementRecord, StatementStatus } from '../model/payments'

/**
 * Everything the office's order screens read, and the changes they make.
 * The prototype supplies invented orders shared with the ordering prototype; the
 * Supabase adapter (task 1.17 onward) will read through row-level security and
 * confirm and change lines through the use cases.
 */
export interface OfficeSource {
  /** Part of every query key, so data from two sources never mixes in the cache. */
  readonly key: string
  getSession(): Promise<OfficeSession>
  /** Every order of the business's clients, newest first. */
  listOrders(): Promise<OfficeOrder[]>
  /** One page of the business's orders that match a search, in its order, and how many match in all. */
  searchOrders(search: OrderSearch, today: IsoDate, page: number): Promise<{ orders: OfficeOrder[]; matches: number }>
  /** Saves the invoices of the orders a view shows: a spreadsheet, or their PDFs in a ZIP. Gives how many it holds (none: nothing saved). */
  exportInvoices(kind: 'sheet' | 'pdfs', target: ExportTarget, today: IsoDate, words: ExportHeadings): Promise<number>
  /** Saves the orders a view shows as a spreadsheet, one row each. Gives how many it holds (none: nothing saved). */
  exportOrders(target: ExportTarget, today: IsoDate, words: OrderHeadings): Promise<number>
  /** The person's saved views and those shared with the office, by name. */
  listSavedViews(): Promise<SavedView[]>
  /** Keeps a view, new or changed. Refused when the name is taken (`in_use`) or the person has 30 (`too_many`). Safe to call again: the id is made here. */
  saveView(view: SavedViewChange): Promise<void>
  /** Takes away one of the person's own views. Safe to call again. */
  removeView(id: string): Promise<void>
  /** The person's views bar as last saved, built-in and saved views in their order; undefined when never saved. */
  getViewBar(): Promise<string[] | undefined>
  /** Keeps the person's bar whole, in its order. Safe to call again. */
  setViewBar(views: string[]): Promise<void>
  /** Calls `changed` when an order may have been added or changed. Gives the way to stop. */
  listenForOrders(changed: () => void): () => void
  /** Confirms a sent order as the office saw it: refused when it changed since, when nothing on it has a price, or while the kitchen asks to cancel it. Safe to call again: a confirmed order stays confirmed. */
  confirmOrder(reference: string, revision: number): Promise<OfficeOrder>
  /** Takes back the confirmation made at that time, for two minutes. Refused when there is a later one. Safe to call again: a sent order stays sent. */
  undoConfirm(reference: string, confirmedAt?: string): Promise<OfficeOrder>
  /** Changes one line's quantity, removes it with a reason, or prices it. Refused when the order changed since the office saw it. */
  editLine(reference: string, revision: number, edit: OfficeLineEdit): Promise<OfficeOrder>
  /** Adds a product, on its own or in place of a line, which is kept as a substitution. Refused when the order changed since the office saw it. */
  addLine(reference: string, revision: number, line: OfficeNewLine): Promise<OfficeOrder>
  /** Answers the kitchen's cancel request: cancels the order or keeps it. Refused when the order changed since the office saw it. */
  answerCancel(reference: string, revision: number, cancel: boolean): Promise<OfficeOrder>
  /** The business cancels a sent order itself, saying why: the customer and the drivers are told. Refused when the order changed since the office saw it, or is invoiced. */
  /** With the reason chosen; Other may need words, and the server checks again. */
  cancelOrder(reference: string, revision: number, pick: ReasonPick): Promise<OfficeOrder>
  /** Sends an invoiced order back to be invoiced, saying why: its invoice voided now, or revised when invoiced again. The method only when the business asks each time. */
  correctInvoice(reference: string, revision: number, pick: ReasonPick, method?: CorrectionMethod, cancel?: boolean): Promise<OfficeOrder>
  /** Moves an order not yet invoiced to another delivery day. Refused when the order changed since the office saw it, or while the kitchen asks to cancel it. */
  moveDelivery(reference: string, revision: number, day: IsoDate): Promise<OfficeOrder>
  /** Marks what the order needed looked at handled. Again changes nothing. */
  handleLook(reference: string): Promise<OfficeOrder>
  /** The invoice of a confirmed order, once it can no longer be taken back and everything sent has a price. Null while the server has not issued it yet. */
  getInvoice(reference: string): Promise<OfficeInvoice | null>
  /** A link to a signature, good for a while. */
  signatureLink(path: string): Promise<string>
  /** The order's recorded steps as this person may read them; null where none are kept (the prototype). */
  orderHistory(locationId: string, reference: string): Promise<HistoryRecord[] | null>
  /** A link to an invoice's PDF, good for a while. */
  invoiceLink(path: string): Promise<string>
  /** Invoices that should have printed by themselves and were not sent, until someone prints them. */
  listPrintProblems(): Promise<PrintProblem[]>
  /** The printers invoices can be sent to, the default first. None: they print only here. */
  listPrinters(): Promise<Printer[]>
  /** Sends an order's issued invoice to a printer. Safe to call again with the same key: one press sends once. */
  printInvoice(reference: string, printerId: string, submitKey: string): Promise<'sending' | 'sent'>
  /** The catalog at the prices of the location's client. */
  getCatalog(locationId: string): Promise<Catalog>
  /** The times chefs may ask for. One setting for the whole business. */
  getDeliveryTimes(): Promise<DeliveryTimeSetting>
  /** Replaces the setting, whole. Orders already sent keep the time they asked for. */
  saveDeliveryTimes(setting: DeliveryTimeSetting): Promise<DeliveryTimeSetting>
  /** The business's settings, through the one settings module. */
  getSettings(): Promise<OfficeSettings>
  /** Saves changes together, all or nothing. One about money or numbering needs `confirmed`. Throws a `RefusedError`. */
  changeSettings(changes: SettingEdit[], confirmed: boolean): Promise<void>
  /** The office and the drivers. */
  listMembers(): Promise<Member[]>
  /** Adds someone with a sign-in they can use straight away. Throws a `RefusedError`. */
  /** Gives the person's id. */
  inviteMember(member: NewMember): Promise<string | undefined>
  changeMember(change: MemberChange): Promise<void>
  /** The printers with their addresses, for Settings. */
  listPrinterEntries(): Promise<PrinterEntry[]>
  savePrinter(printer: PrinterEdit): Promise<void>
  removePrinter(id: string): Promise<void>
  /** The routes, their stops and the day's changes. */
  listRoutes(): Promise<RouteBook>
  /** Makes one change to the routes; a new route gives its id. Throws a `RefusedError` (`name_taken` for a name in use). */
  changeRoutes(change: RouteChange): Promise<string | undefined>
  /** The business's roles, with how many people hold each. */
  listRoles(): Promise<RoleEntry[]>
  /** Makes one change to roles; a new role gives its id. Throws a `RefusedError` (`in_use`, `last_manager`, `invalid`). */
  changeRoles(change: RoleChange): Promise<string | undefined>
  /** The business's products and categories, for Negocio, Productos. */
  listProducts(): Promise<ProductBook>
  /** Adds or changes a product; gives its id. Throws a `RefusedError` (`invalid` for a code another product has). */
  saveProduct(product: ProductValues): Promise<string>
  /** Brings back a spreadsheet of products, all its rows or none. Throws a `RefusedError` (`invalid` while any row has a problem). */
  importProducts(table: string[][]): Promise<{ added: number; changed: number; same: number }>
  /** Sets a product's photo in its two sizes, or takes it off with none. Throws a `RefusedError` (`invalid` for a file that is not a photo). */
  setProductPhoto(productId: string, photo: { large: Blob; thumb: Blob } | null): Promise<void>
  /** A client's and its locations' own settings, beside the business's. */
  getClientSettings(clientId: string): Promise<ClientSettings>
  /** Whether the client's people sign on their own device; null: as the business says. */
  saveClientSettings(clientId: string, clientSigns: boolean | null): Promise<void>
  /** How a client's invoices are signed, or one location's (`locationId`); what is left out is the level above's. */
  saveSigningChoices(clientId: string, locationId: string | null, own: SigningChoices): Promise<void>
  /** The business's events, a client's or a location's: each level's own answers from the business down. Throws `not_allowed` for one not the business's. */
  readEventSettings(place: EventPlace): Promise<EventLevelView>
  /** A level's own answers; null follows the level above again. */
  saveEventSettings(place: EventPlace, changes: readonly EventChange[]): Promise<void>
  /** Whether everyone at a client's locations, or one location, is told; null follows the level above. */
  saveTellEveryone(place: EventPlace, everyone: boolean | null): Promise<void>
  /** Records that the office looks at a location as its people see it, and names it. Throws `not_allowed` for one not the business's. */
  seeAsCustomer(locationId: string): Promise<{ locationId: string; locationName: string; clientId: string; clientName: string }>
  /** Google's suggestions for an address being typed, in one search's session. Past the day's cap or when Google does not answer, nothing to suggest: the address is typed by hand. */
  suggestAddresses(text: string, session: string, language: 'en' | 'es'): Promise<LookupAnswer<AddressSuggestion[]>>
  /** The picked suggestion checked, ending the search's session; null when it is not a street address. */
  pickAddress(placeId: string, session: string, language: 'en' | 'es'): Promise<LookupAnswer<CheckedAddress | null>>
  /** Google's standard form of a typed address, and whether to take it without asking. */
  checkAddress(lines: string[]): Promise<LookupAnswer<AddressCheck>>
  /** A client's invoices still owed, oldest first, its credit, and the methods the business takes. */
  listOwedInvoices(clientId: string): Promise<ClientOwed>
  /** A client's balance, each location's, its aging, terms in force and billing contacts. */
  clientBalance(clientId: string): Promise<ClientBalance>
  /** A client's billing contacts, the whole list; gives it back as saved. Throws `stale` when one changed meanwhile, `invalid` for an email twice. */
  saveBillingContacts(clientId: string, contacts: BillingContactDraft[]): Promise<BillingContact[]>
  /** A client's own payment settings; null puts the business's back. */
  saveClientPayments(clientId: string, own: ClientPaymentsChange): Promise<void>
  /** What a client's people may use, where it differs from the business; null puts the business's back. */
  saveClientFeatures(clientId: string, own: ClientFeaturesChange): Promise<void>
  /** Payments newest first: one by its id, those on an invoice, a client's, by check number, or the latest. */
  findPayments(filter: PaymentFilter): Promise<PaymentRecord[]>
  /** Every client owing, overdue first, with the columns added up. */
  agingReport(): Promise<AgingReport>
  /** Statements, drafts first, then the newest: a client's, or by status. */
  listStatements(filter: { clientId?: string; status?: StatementStatus }): Promise<StatementRecord[]>
  /** One statement with its invoices by location, its files' links, where it went and the payments that answered it. Throws `not_allowed` for one not the business's. */
  getStatement(statementId: string): Promise<StatementDetail>
  /** Prepares a client's statement as of today, its files built at once; `replaces` prepares a draft again. Safe to call again with the same request id. None when nothing is owed. */
  prepareStatement(request: { clientId: string; locationId?: string; replaces?: string; requestId: string }): Promise<PreparedStatement>
  /** Sends a statement to its billing contacts (Try again after a failure), or a sent one again to the addresses named. Each address once, whatever is retried. Throws `stale` while a send waits. */
  sendStatement(request: { statementId: string; to?: string[]; requestId: string }): Promise<{ sent: number; failed: number }>
  /** Drops a draft, with why. Throws `stale` for one sent or sending. */
  cancelStatement(statementId: string, reason: string): Promise<void>
  /** Records money received against the invoices named; what is over becomes credit. Safe to call again with the same request id. Throws a `RefusedError` (`stale` when one is no longer owed). */
  recordPayment(payment: RecordPaymentInput): Promise<{ paymentId: string; creditCents: number }>
  /** Takes a whole payment back, saying why: its invoices owe again. Again changes nothing. */
  reversePayment(paymentId: string, kind: ReverseKind, reason: string): Promise<void>
  /** Takes one application off its invoice, saying why; the money returns to the client's credit. Gives how much returned. */
  reverseApplication(applicationId: string, reason: string): Promise<number>
  /** Applies the client's credit to one invoice: the amount given, else as much as both allow. Safe to call again with the same request id. Gives how much was applied. */
  applyCredit(clientId: string, invoiceId: string, requestId: string, amountCents?: number): Promise<number>
  /** An invoice's lines, what each still has to credit, and its memos, newest first. Throws `not_allowed` for one not the business's. */
  creditMemos(invoiceId: string): Promise<CreditableInvoice>
  /** Credits part of a delivered invoice; paid beyond what it now owes, the excess is the client's credit. Safe to call again with the same request id. Throws `closed` before delivery. */
  issueCreditMemo(request: IssueCreditMemoInput): Promise<{ memoId: string; number: string; totalCents: number; returnedCents: number }>
  /** Voids a memo, with why: its invoice owes that amount again. Again changes nothing. */
  voidCreditMemo(memoId: string, reason: string): Promise<{ memoId: string; number: string; voided: boolean }>
  /** When the business set its opening balance, or null before it has: statements are sent only once it has. */
  openingBalance(): Promise<OpeningBalanceSet | null>
  /** Every invoice before the day still owing, by client, to tick as paid before the app. Changes nothing. Throws `invalid` for a day after today. */
  previewOpeningBalance(asOf: string): Promise<OpeningBalancePreview>
  /** Settles every invoice before the day except the numbers named as still owed: one payment per client. Once only (`stale` after). Safe to call again with the same request id. */
  setOpeningBalance(request: { asOf: string; open: string[]; requestId: string }): Promise<OpeningBalanceDone>
  /** The business's price lists, with who orders at each. */
  listPriceLists(): Promise<PriceListSummary[]>
  /** One list with every price on it. */
  getPriceList(id: string): Promise<PriceListDetail>
  /** A new list (a copy of another when named), or one renamed or made the default; gives its id. Throws a `RefusedError` (`invalid` for a name in use). */
  savePriceList(list: { id?: string; name: string; copyFrom?: string; isDefault: boolean }): Promise<string>
  /** Throws a `RefusedError` (`in_use` while a client, a location or the default uses it). */
  removePriceList(id: string): Promise<void>
  /** Sets prices in cents, or takes products off the list with null. Reaches new orders only. */
  setPrices(listId: string, changes: { productId: string; price: number | null }[]): Promise<void>
  /** Brings back a price spreadsheet, all its rows or none. */
  importPrices(listId: string, table: string[][]): Promise<{ set: number; removed: number; same: number }>
  /** A client's list, or a location's own (null: its client's). */
  assignPriceList(target: { clientId: string } | { locationId: string }, listId: string | null): Promise<void>
  /** Photos asked of the generator in the last day that are on their way or wait for an answer. */
  listPhotoRequests(): Promise<PhotoRequest[]>
  /** Calls `changed` when a photo request may have changed. Gives the way to stop. */
  listenForPhotoRequests(changed: () => void): () => void
  /** Asks the business's generator for a photo of the product; answers at once, the photo comes later. Throws a `RefusedError` (`failed` when the generator did not take it). */
  generateProductPhoto(productId: string): Promise<{ requestId: string; started: boolean }>
  /** Keeps a generated photo that waits, discards it, or undoes one taken at once. */
  answerProductPhoto(requestId: string, answer: 'keep' | 'discard' | 'undo'): Promise<void>
  /** Where kept product photos can be shown from, by path. A photo that cannot be read is left out. */
  productPhotoLinks(paths: string[]): Promise<Map<string, string>>
  /** Each product's photo by its id, for the order's lines. A product without a photo is left out. */
  productPhotos(): Promise<Record<string, string>>
  /** The business's clients, with how many locations and people each has. */
  listClients(): Promise<ClientSummary[]>
  /** One client's details, locations and people. */
  getClient(id: string): Promise<ClientDetail>
  /** Makes one change to a client; a new client, location or person gives its id. Throws a `RefusedError` (`invalid` for a name in use or someone already in the business). */
  changeClients(change: ClientChange): Promise<string | undefined>
  /** Keeps a logo, wordmark or app icon and sets it. Throws a `RefusedError` saying why a file is refused. */
  setBrandImage(kind: BrandImage, file: File): Promise<void>
  /** Where a kept brand image can be shown from. */
  brandImageUrl(path: string): string
  /** The colors, logos and app icon found on the business's website; changes nothing. Throws a `RefusedError` (`website`, `unreachable` or `nothing_found`). */
  brandFromWebsite(website: string): Promise<SiteBrand>
}

export const officeSourceKey: InjectionKey<OfficeSource> = Symbol('office-source')

export function useOfficeSource(): OfficeSource {
  const source = inject(officeSourceKey)
  if (!source) throw new Error('No office source was provided above this screen.')
  return source
}
