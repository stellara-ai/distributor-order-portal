/** The order use cases. Each decides whether it is the chef's, the office's or the driver's. */
import { createChefOrderStore } from '../_shared/adapters/chefOrderStore.ts'
import { createDriverStore } from '../_shared/adapters/driverStore.ts'
import { createFavoriteStore } from '../_shared/adapters/favoriteStore.ts'
import { createOfficeOrderStore } from '../_shared/adapters/officeOrderStore.ts'
import { createProductLookStore } from '../_shared/adapters/productLookStore.ts'
import { createSavedViewStore } from '../_shared/adapters/savedViewStore.ts'
import { createSendAnswerStore } from '../_shared/adapters/scheduledSendStore.ts'
import { type Action, serveUseCases } from '../_shared/server.ts'
import { type DriverStore, invoiceOrder, setLoaded, setStopOrder } from '../_shared/use-cases/driving.ts'
import { type FavoriteStore, removeFavorite, saveFavorite, setFavorite, setFavoriteAutoSend, setFavoriteLines, setReminder, skipFavorite } from '../_shared/use-cases/favorites.ts'
import { correctInvoice } from '../_shared/use-cases/invoiceCorrections.ts'
import { setProductLook } from '../_shared/use-cases/productLook.ts'
import { removeView, saveView, type SavedViewStore, setViewBar } from '../_shared/use-cases/savedViews.ts'
import { answerScheduledSend } from '../_shared/use-cases/scheduledSends.ts'
import { askToCancel, changeOrder, type ChefOrderStore, submitOrder } from '../_shared/use-cases/chefOrders.ts'
import { addLine, answerCancel, cancelOrderByBusiness, confirmOrder, editLine, handleLook, moveDelivery, type OfficeOrderStore, saveDeliveryTimes, undoConfirm } from '../_shared/use-cases/officeOrders.ts'

type UseCase<Store> = (store: Store, input: unknown, now: string) => Promise<unknown>

const chef = (run: UseCase<ChefOrderStore>): Action => (caller, input) => run(createChefOrderStore(caller), input, new Date().toISOString())
const driver = (run: (store: DriverStore, input: unknown) => Promise<unknown>): Action => (caller, input) => run(createDriverStore(caller), input)
const views = (run: (store: SavedViewStore, input: unknown) => Promise<unknown>): Action => (caller, input) => run(createSavedViewStore(caller), input)
const favorites = (run: (store: FavoriteStore, input: unknown) => Promise<unknown>): Action => (caller, input) => run(createFavoriteStore(caller), input)
const office = (run: UseCase<OfficeOrderStore>): Action => (caller, input) => run(createOfficeOrderStore(caller), input, new Date().toISOString())

serveUseCases('orders', {
  submitOrder: chef(submitOrder),
  changeOrder: chef(changeOrder),
  askToCancel: chef(askToCancel),
  editLine: office(editLine),
  addLine: office(addLine),
  answerCancel: office(answerCancel),
  cancelOrderByBusiness: office(cancelOrderByBusiness),
  moveDelivery: office(moveDelivery),
  handleLook: office(handleLook),
  confirmOrder: office(confirmOrder),
  undoConfirm: office(undoConfirm),
  correctInvoice: office(correctInvoice),
  saveDeliveryTimes: office(saveDeliveryTimes),
  setLoaded: driver(setLoaded),
  invoiceOrder: driver(invoiceOrder),
  setStopOrder: driver(setStopOrder),
  saveView: views(saveView),
  removeView: views(removeView),
  setViewBar: views(setViewBar),
  saveFavorite: favorites(saveFavorite),
  setFavorite: favorites(setFavorite),
  setFavoriteLines: favorites(setFavoriteLines),
  removeFavorite: favorites(removeFavorite),
  skipFavorite: favorites(skipFavorite),
  setReminder: favorites(setReminder),
  setFavoriteAutoSend: favorites(setFavoriteAutoSend),
  answerScheduledSend: (caller, input) => answerScheduledSend(createSendAnswerStore(caller), createChefOrderStore(caller), input),
  setProductLook: (caller, input) => setProductLook(createProductLookStore(caller), input),
})
