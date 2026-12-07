import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, onScopeDispose, type Ref } from 'vue'

import { StaleOrderError } from '@core/chefChanges'
import type { DeliveryTimeSetting } from '@core/delivery'
import type { CorrectionMethod } from '@core/order'
import type { IsoDate } from '@core/ordering'
import type { ExportHeadings, OrderHeadings } from '@core/invoiceExport'
import { type OrderSearch, PAGE_SIZE } from '@core/orderSearch'
import type { BrandImage } from '@core/settings'
import type { IssueCreditMemoInput } from '@core/creditMemos'
import { UndoExpiredError } from '@core/orderStatus'

import type { OfficeOrder, ReasonPick } from '../model'
import type { OfficeLineEdit, OfficeNewLine } from '../model/lines'
import type { ClientChange } from '../model/clients'
import type { RoleChange } from '../model/roles'
import type { RouteChange } from '../model/routes'
import type { SavedViewChange } from '../model/savedViews'
import type { ExportTarget } from '../model/exports'
import type { BillingContactDraft, ClientPaymentsChange, PaymentFilter, RecordPaymentInput, ReverseKind, StatementStatus } from '../model/payments'
import type { MemberChange, NewMember, OfficeSettings, PrinterEdit, SettingEdit } from '../model/settings'
import { useOfficeSource } from './source'

const root = 'office'

export function useOfficeSessionQuery() {
  const source = useOfficeSource()
  return useQuery({ queryKey: [root, source.key, 'session'], queryFn: () => source.getSession() })
}

/**
 * Every order. A new or changed order arrives live (`useLiveOrders`); fetched again every five
 * minutes and on return to the app as the safety net, since a live line can drop without saying so.
 */
export function useOfficeOrdersQuery() {
  const source = useOfficeSource()
  return useQuery({
    queryKey: [root, source.key, 'orders'],
    queryFn: () => source.listOrders(),
    refetchInterval: 300_000,
  })
}

/**
 * One search of the business's orders, page by page: the next page loads as the list is scrolled.
 * Read again when the search or the day changes; the pages already shown stay until the new ones come.
 */
/**
 * The orders a typed number names exactly, as an order number or an invoice number (a voided one's
 * too): each search's first page, the references once each.
 */
export function useOrdersByNumber() {
  const source = useOfficeSource()
  return useMutation({
    mutationFn: async ({ searches, today }: { searches: OrderSearch[]; today: IsoDate }) => {
      const found = await Promise.all(searches.map((search) => source.searchOrders(search, today, 0)))
      return [...new Set(found.flatMap((page) => page.orders.map((order) => order.reference)))]
    },
    retry: 0,
    onError: (error) => console.error('Finding the order failed', error),
  })
}

export function useOrderSearch(search: () => OrderSearch, today: () => IsoDate | undefined) {
  const source = useOfficeSource()
  return useInfiniteQuery(() => ({
    queryKey: [root, source.key, 'search', search(), today()],
    queryFn: ({ pageParam }) => source.searchOrders(search(), today() as IsoDate, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (pages.length * PAGE_SIZE < last.matches ? pages.length : undefined),
    enabled: today() !== undefined,
    placeholderData: keepPreviousData,
  }))
}

/** Saves the orders a view shows, or their invoices, as a file; never retried on its own. Gives how many it held. */
export function useExport() {
  const source = useOfficeSource()
  return useMutation({
    mutationFn: ({ kind, target, today, words }: { kind: ExportKind; target: ExportTarget; today: IsoDate; words: { invoices: ExportHeadings; orders: OrderHeadings } }) =>
      kind === 'orders' ? source.exportOrders(target, today, words.orders) : source.exportInvoices(kind, target, today, words.invoices),
    retry: 0,
    onError: (error) => console.error('Exporting failed', error),
  })
}

/** The three files an export makes: the orders, their invoices, or the invoices' PDFs. */
export type ExportKind = 'orders' | 'sheet' | 'pdfs'

/** The person's saved views and those shared with the office, by name. */
export function useSavedViewsQuery() {
  const source = useOfficeSource()
  return useQuery({ queryKey: [root, source.key, 'views'], queryFn: () => source.listSavedViews() })
}

/** Keeps a view, new or changed; the list is read again either way. */
export function useSaveView() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (view: SavedViewChange) => source.saveView(view),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [root, source.key, 'views'] }),
  })
}

/** The person's views bar as last saved; undefined when never saved (the three built in). */
export function useViewBarQuery() {
  const source = useOfficeSource()
  return useQuery({ queryKey: [root, source.key, 'viewBar'], queryFn: async () => (await source.getViewBar()) ?? null })
}

/** Keeps the bar whole. Shown at once; put back as it was if the server refuses it. */
export function useSetViewBar() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  const key = [root, source.key, 'viewBar']
  return useMutation({
    mutationFn: (views: string[]) => source.setViewBar(views),
    onMutate: async (views) => {
      await queryClient.cancelQueries({ queryKey: key })
      const before = queryClient.getQueryData<string[] | null>(key)
      queryClient.setQueryData(key, views)
      return { before }
    },
    onError: (_error, _views, context) => queryClient.setQueryData(key, context?.before ?? null),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  })
}

/** Takes away one of the person's own views. */
export function useRemoveView() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => source.removeView(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [root, source.key, 'views'] }),
  })
}

/** The live doorbell for the office's orders: one per screen, in the office's frame. */
export function useLiveOrders() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  onScopeDispose(source.listenForOrders(() => void queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] })))
}

/** Refused because the order changed since the office saw it. */
export function isStale(error: unknown): boolean {
  return error instanceof StaleOrderError
}

/** Refused because the time to undo has passed. */
export function isUndoExpired(error: unknown): boolean {
  return error instanceof UndoExpiredError
}

/** Confirming is never retried on its own: the person sees a failure and taps again, which is safe. */
export function useConfirmOrder() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ reference, revision }: { reference: string; revision: number }) => source.confirmOrder(reference, revision),
    retry: 0,
    // The screen shows the person a plain message; the cause is kept for whoever investigates.
    onError: (error) => {
      console.error('Confirming the order failed', error)
      // The kitchen changed it: show the office the order as it is now.
      if (isStale(error)) return queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] }),
  })
}

/** Undo, like Confirm, is never retried on its own; pressing it again is safe. */
export function useUndoConfirm() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ reference, confirmedAt }: { reference: string; confirmedAt?: string }) => source.undoConfirm(reference, confirmedAt),
    retry: 0,
    onError: (error) => {
      console.error('Undoing the confirmation failed', error)
      // Not waited for: without a connection the list's own retries would hold back the message.
      void queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] }),
  })
}

/** Like confirming, a change is never retried on its own. */
export function useEditLine() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ reference, revision, edit }: { reference: string; revision: number; edit: OfficeLineEdit }) =>
      source.editLine(reference, revision, edit),
    retry: 0,
    onError: (error) => {
      console.error('Changing the order line failed', error)
      if (isStale(error)) return queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] }),
  })
}

/** Like changing a line, never retried on its own. */
export function useAddLine() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ reference, revision, line }: { reference: string; revision: number; line: OfficeNewLine }) =>
      source.addLine(reference, revision, line),
    retry: 0,
    onError: (error) => {
      console.error('Adding to the order failed', error)
      if (isStale(error)) return queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] })
    },
    // A price saved for the client changes the catalog too.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] }),
        queryClient.invalidateQueries({ queryKey: [root, source.key, 'catalog'] }),
      ]),
  })
}

/** Never retried on its own; pressing it again is safe. */
export function useAnswerCancel() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ reference, revision, cancel }: { reference: string; revision: number; cancel: boolean }) =>
      source.answerCancel(reference, revision, cancel),
    retry: 0,
    onError: (error) => {
      console.error('Answering the cancel request failed', error)
      // Not waited for: without a connection the list's own retries would hold back the message.
      void queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] }),
  })
}

/** Never retried on its own; canceling an order already canceled changes nothing. */
export function useCancelOrder() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ reference, revision, pick }: { reference: string; revision: number; pick: ReasonPick }) => source.cancelOrder(reference, revision, pick),
    retry: 0,
    onError: (error) => {
      console.error('Canceling the order failed', error)
      void queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] }),
  })
}

/** Never retried on its own; asking again for an order already being corrected changes nothing. */
export function useCorrectInvoice() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ reference, revision, pick, method, cancel }: { reference: string; revision: number; pick: ReasonPick; method?: CorrectionMethod; cancel?: boolean }) =>
      source.correctInvoice(reference, revision, pick, method, cancel),
    retry: 0,
    onError: (error) => {
      console.error('Correcting the invoice failed', error)
      void queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] })
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [root, source.key] }),
  })
}

/** Never retried on its own, though marking it handled again changes nothing. */
export function useHandleLook() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (reference: string) => source.handleLook(reference),
    retry: 0,
    onError: (error) => console.error('Marking it handled failed', error),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] }),
  })
}

/** Never retried on its own; moving an order to the day it is already on changes nothing. */
export function useMoveDelivery() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ reference, revision, day }: { reference: string; revision: number; day: IsoDate }) =>
      source.moveDelivery(reference, revision, day),
    retry: 0,
    onError: (error) => {
      console.error('Changing the delivery day failed', error)
      // Not waited for: without a connection the list's own retries would hold back the message.
      void queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [root, source.key, 'orders'] }),
  })
}

/** The invoice of the order given, if any; read again when the order it was drawn from changes. */
export function useInvoiceQuery(order: Ref<OfficeOrder | undefined>) {
  const source = useOfficeSource()
  return useQuery({
    queryKey: computed(() => [root, source.key, 'invoice', order.value?.reference, order.value?.revision, order.value?.status]),
    queryFn: () => {
      if (!order.value) throw new Error('No order to read the invoice of.')
      return source.getInvoice(order.value.reference)
    },
    enabled: computed(() => order.value !== undefined),
    // It does not change until the order does. Until the server has issued it, it is asked for again.
    staleTime: Infinity,
    refetchInterval: ({ state }) => (state.data === null ? 10_000 : false),
  })
}

/** The open invoice's own file, linked before it is pressed: a phone opens nothing that had to wait. */
export function useInvoiceLinkQuery(path: Ref<string | undefined>) {
  const source = useOfficeSource()
  return useQuery({
    queryKey: [root, source.key, 'invoice-link', path],
    queryFn: () => source.invoiceLink(path.value as string),
    enabled: computed(() => path.value !== undefined),
    // The link ends after a quarter of an hour.
    staleTime: 600_000,
    refetchInterval: 600_000,
  })
}

/** A client's catalog, read only once the office asks for a product. */
export function useOfficeCatalogQuery(locationId: Ref<string>, wanted: Ref<boolean>) {
  const source = useOfficeSource()
  return useQuery({
    queryKey: [root, source.key, 'catalog', locationId],
    queryFn: () => source.getCatalog(locationId.value),
    enabled: computed(() => wanted.value),
  })
}

export function useDeliveryTimesQuery() {
  const source = useOfficeSource()
  return useQuery({ queryKey: [root, source.key, 'delivery-times'], queryFn: () => source.getDeliveryTimes() })
}

/** Never retried on its own: the person sees a failure and saves again, which is safe. */
export function useSaveDeliveryTimes() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (setting: DeliveryTimeSetting) => source.saveDeliveryTimes(setting),
    retry: 0,
    onError: (error) => console.error('Saving the delivery times failed', error),
    onSuccess: (saved) => queryClient.setQueryData([root, source.key, 'delivery-times'], saved),
  })
}

export function usePrintersQuery() {
  const source = useOfficeSource()
  return useQuery({ queryKey: [root, source.key, 'printers'], queryFn: () => source.listPrinters() })
}

/** Never retried on its own: the person sees a failure and presses again, which sends once. */
export function usePrintInvoice() {
  const source = useOfficeSource()
  return useMutation({
    mutationFn: ({ reference, printerId, submitKey }: { reference: string; printerId: string; submitKey: string }) => source.printInvoice(reference, printerId, submitKey),
    retry: 0,
    onError: (error) => console.error('Sending the invoice to the printer failed', error),
  })
}

/** Refreshed with the orders, so a print that failed is seen while the inbox is open. */
export function usePrintProblemsQuery() {
  const source = useOfficeSource()
  return useQuery({ queryKey: [root, source.key, 'print-problems'], queryFn: () => source.listPrintProblems(), refetchInterval: 60_000 })
}

/** The signature on an order's invoice, read while the order is open. */
export function useSignatureQuery(path: Ref<string | undefined>) {
  const source = useOfficeSource()
  return useQuery({
    queryKey: [root, source.key, 'signature', path],
    queryFn: () => source.signatureLink(path.value as string),
    enabled: computed(() => path.value !== undefined),
    // The link ends after a quarter of an hour.
    staleTime: 600_000,
  })
}

/** The open order's recorded steps, read again whenever the order changes. */
export function useOrderHistoryQuery(order: Ref<OfficeOrder | undefined>) {
  const source = useOfficeSource()
  return useQuery({
    // Read again on any change to the order, its signatures, and its invoice being issued (which changes no revision).
    queryKey: computed(() => [
      root, source.key, 'order-history', order.value?.locationId, order.value?.reference, order.value?.revision, order.value?.status, order.value?.signed?.length,
      order.value?.invoiced,
    ]),
    queryFn: () => source.orderHistory(order.value?.locationId as string, order.value?.reference as string),
    enabled: computed(() => order.value !== undefined),
  })
}

export function useSettingsQuery() {
  const source = useOfficeSource()
  return useQuery({ queryKey: [root, source.key, 'settings'], queryFn: () => source.getSettings() })
}

/**
 * Saves settings. The screen shows the new values at once; if they cannot be saved, they go back
 * and the screen says why. Never retried on its own.
 */
export function useChangeSettings() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  const key = [root, source.key, 'settings']
  return useMutation({
    mutationFn: ({ changes, confirmed }: { changes: SettingEdit[]; confirmed: boolean }) => source.changeSettings(changes, confirmed),
    retry: 0,
    async onMutate({ changes }) {
      await queryClient.cancelQueries({ queryKey: key })
      const before = queryClient.getQueryData<OfficeSettings>(key)
      if (before) queryClient.setQueryData<OfficeSettings>(key, { ...before, values: { ...before.values, ...Object.fromEntries(changes.map(({ key: name, value }) => [name, value])) } })
      return { before }
    },
    onError(error, _vars, context) {
      console.error('Saving the settings failed', error)
      if (context?.before) queryClient.setQueryData(key, context.before)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [root, source.key] }),
  })
}

export function useMembersQuery() {
  const source = useOfficeSource()
  return useQuery({ queryKey: [root, source.key, 'members'], queryFn: () => source.listMembers() })
}

export function usePrinterEntriesQuery() {
  const source = useOfficeSource()
  return useQuery({ queryKey: [root, source.key, 'printer-entries'], queryFn: () => source.listPrinterEntries() })
}

/** Adding, changing or removing people and printers: never retried on its own; the lists and the setup card are read again after. */
export function useTeamChange() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    /** Gives the new person's id when adding someone. */
    mutationFn: async (change: { kind: 'invite'; member: NewMember } | { kind: 'member'; change: MemberChange } | { kind: 'printer'; printer: PrinterEdit } | { kind: 'removePrinter'; id: string }): Promise<string | undefined> => {
      if (change.kind === 'invite') return source.inviteMember(change.member)
      if (change.kind === 'member') await source.changeMember(change.change)
      else if (change.kind === 'printer') await source.savePrinter(change.printer)
      else await source.removePrinter(change.id)
      return undefined
    },
    retry: 0,
    onError: (error) => console.error('Saving the change failed', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [root, source.key] }),
  })
}

/** Uploading a logo, wordmark or app icon; the settings are read again after. */
export function useBrandImage() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ kind, file }: { kind: BrandImage; file: File }) => source.setBrandImage(kind, file),
    retry: 0,
    onError: (error) => console.error('Keeping the image failed', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [root, source.key] }),
  })
}

/** Reading the business's look from its website; it changes nothing, so nothing is read again. */
export function useBrandFromWebsite() {
  const source = useOfficeSource()
  return useMutation({
    mutationFn: (website: string) => source.brandFromWebsite(website),
    retry: 0,
    onError: (error) => console.error('Reading the website failed', error),
  })
}

/** Where a kept brand image is shown from. */
export function useBrandImageUrl(): (path: string) => string {
  const source = useOfficeSource()
  return (path) => source.brandImageUrl(path)
}

/** The routes, their stops and the day's changes, for Negocio, Rutas. */
export function useRoutesQuery() {
  const source = useOfficeSource()
  return useQuery({ queryKey: [root, source.key, 'routes'], queryFn: () => source.listRoutes() })
}

/** One change to the routes: never retried on its own; the routes are read again after. */
export function useRouteChange() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (change: RouteChange) => source.changeRoutes(change),
    retry: 0,
    onError: (error) => console.error('Saving the route failed', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [root, source.key, 'routes'] }),
  })
}

/** The business's clients, for Negocio, Clientes. */
export function useClientsQuery() {
  const source = useOfficeSource()
  return useQuery({ queryKey: [root, source.key, 'clients'], queryFn: () => source.listClients() })
}

/** One client's page. */
export function useClientQuery(id: Ref<string>) {
  const source = useOfficeSource()
  return useQuery({ queryKey: computed(() => [root, source.key, 'clients', id.value]), queryFn: () => source.getClient(id.value) })
}

/** One change to a client: never retried on its own. Everything the office reads is read again after, as names show on orders and routes. */
export function useClientChange() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (change: ClientChange) => source.changeClients(change),
    retry: 0,
    onError: (error) => console.error('Saving the client failed', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [root, source.key] }),
  })
}

/**
 * The products' photos for the order's lines, when the business shows them (on unless turned off in
 * Negocio, Aspecto). Links last an hour, so they are read again after 45 minutes.
 */
export function useLinePhotos() {
  const source = useOfficeSource()
  const session = useOfficeSessionQuery()
  const shown = computed(() => session.data.value !== undefined && session.data.value.brand?.productPhotos !== false)
  const photos = useQuery({ queryKey: [root, source.key, 'product-photos'], queryFn: () => source.productPhotos(), enabled: shown, staleTime: 45 * 60_000 })
  return computed(() => (shown.value ? (photos.data.value ?? {}) : undefined))
}

/** The business's roles, for Negocio, Roles and the people forms. */
export function useRolesQuery() {
  const source = useOfficeSource()
  return useQuery({ queryKey: [root, source.key, 'roles'], queryFn: () => source.listRoles() })
}

/** One change to roles, or to who holds one: never retried on its own; the roles and people are read again after. */
export function useRoleChange() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (change: RoleChange) => source.changeRoles(change),
    retry: 0,
    onError: (error) => console.error('Saving the role failed', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [root, source.key] }),
  })
}

/** See a location as its people see it: recorded by the server, which names the location and its client. */
export function useSeeAsCustomer() {
  const source = useOfficeSource()
  return useMutation({ mutationFn: (locationId: string) => source.seeAsCustomer(locationId) })
}

/** A client's invoices still owed, its credit and the methods taken: read when a payment is about to be recorded. */
/** A client's balance, aging, terms in force and billing contacts; waits while there is no client yet. */
export function useClientBalanceQuery(clientId: Ref<string>) {
  const source = useOfficeSource()
  return useQuery({ queryKey: computed(() => [root, source.key, 'client-balance', clientId.value]), queryFn: () => source.clientBalance(clientId.value), enabled: computed(() => clientId.value !== '') })
}

/** One client's balance when an action needs it now (its locations owing), from the same cache as the query. */
export function useFetchClientBalance() {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return (clientId: string) => queryClient.fetchQuery({ queryKey: [root, source.key, 'client-balance', clientId], queryFn: () => source.clientBalance(clientId), staleTime: 30_000 })
}

/** A client's billing contacts, the whole list; never retried on its own. */
export function useSaveBillingContacts(clientId: Ref<string>) {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (contacts: BillingContactDraft[]) => source.saveBillingContacts(clientId.value, contacts),
    retry: 0,
    onSettled: () => void queryClient.invalidateQueries({ queryKey: [root, source.key, 'client-balance', clientId.value] }),
  })
}

/**
 * A client's own payment settings; null puts the business's back. Terms move its invoices' due dates,
 * so everything the office reads is read again.
 */
export function useSaveClientPayments(clientId: Ref<string>) {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (own: ClientPaymentsChange) => source.saveClientPayments(clientId.value, own),
    retry: 0,
    onSettled: () => void queryClient.invalidateQueries({ queryKey: [root, source.key] }),
  })
}

export function useOwedInvoicesQuery(clientId: Ref<string | undefined>) {
  const source = useOfficeSource()
  return useQuery({
    queryKey: computed(() => [root, source.key, 'owed', clientId.value]),
    queryFn: () => source.listOwedInvoices(clientId.value as string),
    enabled: computed(() => clientId.value !== undefined),
  })
}

/** Payments newest first: one by its id, those on an invoice, a client's, by check number, or the latest. */
export function usePaymentsQuery(filter: Ref<PaymentFilter | undefined>) {
  const source = useOfficeSource()
  return useQuery({
    queryKey: computed(() => [root, source.key, 'payments', filter.value]),
    queryFn: () => source.findPayments(filter.value as PaymentFilter),
    enabled: computed(() => filter.value !== undefined),
  })
}

/**
 * A change to money: every order, search and payment read before it may be out of date, so all of the
 * office's reads are read again. Never retried on its own; each carries its request id where one applies.
 */
function useMoneyChange<Input, Answer>(change: (source: ReturnType<typeof useOfficeSource>, input: Input) => Promise<Answer>) {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: Input) => change(source, input),
    retry: 0,
    onSettled: () => void queryClient.invalidateQueries({ queryKey: [root, source.key] }),
  })
}

export const useRecordPayment = () => useMoneyChange((source, payment: RecordPaymentInput) => source.recordPayment(payment))
export const useReversePayment = () =>
  useMoneyChange((source, { paymentId, kind, reason }: { paymentId: string; kind: ReverseKind; reason: string }) => source.reversePayment(paymentId, kind, reason))
export const useReverseApplication = () => useMoneyChange((source, { applicationId, reason }: { applicationId: string; reason: string }) => source.reverseApplication(applicationId, reason))
export const useApplyCredit = () =>
  useMoneyChange((source, { clientId, invoiceId, requestId, amountCents }: { clientId: string; invoiceId: string; requestId: string; amountCents?: number }) =>
    source.applyCredit(clientId, invoiceId, requestId, amountCents),
  )

/** An invoice's lines, what each still has to credit, and its memos; read only where asked. */
export function useCreditMemosQuery(invoiceId: Ref<string | undefined>) {
  const source = useOfficeSource()
  return useQuery({
    queryKey: computed(() => [root, source.key, 'credit-memos', invoiceId.value]),
    queryFn: () => source.creditMemos(invoiceId.value as string),
    enabled: computed(() => invoiceId.value !== undefined),
  })
}
export const useIssueCreditMemo = () => useMoneyChange((source, request: IssueCreditMemoInput) => source.issueCreditMemo(request))
export const useVoidCreditMemo = () => useMoneyChange((source, { memoId, reason }: { memoId: string; reason: string }) => source.voidCreditMemo(memoId, reason))

/** Whether the business has set its opening balance, and when; null before. */
export function useOpeningBalanceQuery(enabled: Ref<boolean> = computed(() => true)) {
  const source = useOfficeSource()
  return useQuery({ queryKey: [root, source.key, 'opening-balance'], queryFn: () => source.openingBalance(), enabled })
}

/** Every invoice before the day still owing, to tick as paid before the app; none until a day is chosen. */
export function useOpeningPreviewQuery(asOf: Ref<string>) {
  const source = useOfficeSource()
  return useQuery({
    queryKey: computed(() => [root, source.key, 'opening-preview', asOf.value]),
    queryFn: () => source.previewOpeningBalance(asOf.value),
    enabled: computed(() => asOf.value !== ''),
  })
}

export const useSetOpeningBalance = () => useMoneyChange((source, request: { asOf: string; open: string[]; requestId: string }) => source.setOpeningBalance(request))

/** Every client owing, overdue first: the Payments screen's Owed. */
export function useAgingQuery() {
  const source = useOfficeSource()
  return useQuery({ queryKey: [root, source.key, 'aging'], queryFn: () => source.agingReport() })
}

/** Statements, drafts first: a client's, or every one. */
export function useStatementsQuery(filter: Ref<{ clientId?: string; status?: StatementStatus } | undefined>) {
  const source = useOfficeSource()
  return useQuery({
    queryKey: computed(() => [root, source.key, 'statements', filter.value]),
    queryFn: () => source.listStatements(filter.value ?? {}),
    enabled: computed(() => filter.value !== undefined),
  })
}

/** One statement; read again while it is being built or sent, so its page follows the worker. */
export function useStatementQuery(statementId: Ref<string>) {
  const source = useOfficeSource()
  return useQuery({
    queryKey: computed(() => [root, source.key, 'statement', statementId.value]),
    queryFn: () => source.getStatement(statementId.value),
    enabled: computed(() => statementId.value !== ''),
    refetchInterval: (query) => {
      const statement = query.state.data
      const working = statement !== undefined && statement.status !== 'canceled' && (!statement.ready || statement.sends.some((send) => send.status === 'waiting' || send.status === 'sending'))
      return working ? 4000 : false
    },
  })
}

export const usePrepareStatement = () => useMoneyChange((source, request: { clientId: string; locationId?: string; replaces?: string; requestId: string }) => source.prepareStatement(request))
export const useSendStatement = () => useMoneyChange((source, request: { statementId: string; to?: string[]; requestId: string }) => source.sendStatement(request))
export const useCancelStatement = () => useMoneyChange((source, { statementId, reason }: { statementId: string; reason: string }) => source.cancelStatement(statementId, reason))
