/** The order use cases. Each decides whether it is the chef's or the office's. */
import { createChefOrderStore } from '../_shared/adapters/chefOrderStore.ts'
import { createOfficeOrderStore } from '../_shared/adapters/officeOrderStore.ts'
import { type Action, serveUseCases } from '../_shared/server.ts'
import { askToCancel, changeOrder, type ChefOrderStore, submitOrder } from '../_shared/use-cases/chefOrders.ts'
import { addLine, answerCancel, confirmOrder, editLine, moveDelivery, type OfficeOrderStore, saveDeliveryTimes, undoConfirm } from '../_shared/use-cases/officeOrders.ts'

type UseCase<Store> = (store: Store, input: unknown, now: string) => Promise<unknown>

const chef = (run: UseCase<ChefOrderStore>): Action => (caller, input) => run(createChefOrderStore(caller), input, new Date().toISOString())
const office = (run: UseCase<OfficeOrderStore>): Action => (caller, input) => run(createOfficeOrderStore(caller), input, new Date().toISOString())

serveUseCases('orders', {
  submitOrder: chef(submitOrder),
  changeOrder: chef(changeOrder),
  askToCancel: chef(askToCancel),
  editLine: office(editLine),
  addLine: office(addLine),
  answerCancel: office(answerCancel),
  moveDelivery: office(moveDelivery),
  confirmOrder: office(confirmOrder),
  undoConfirm: office(undoConfirm),
  saveDeliveryTimes: office(saveDeliveryTimes),
})
