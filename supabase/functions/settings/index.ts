/** The business's settings, printers, own people, routes, clients, products, price lists and address lookups: read them, and change them through the shared rules. */
import { businessPlacesKey, createGoogleAddressLookup, createLookupAllowance } from '../_shared/adapters/addressLookup.ts'
import { createSettingsStore } from '../_shared/adapters/settingsStore.ts'
import { createSiteReader } from '../_shared/adapters/siteReader.ts'
import { createClientSettingsStore } from '../_shared/adapters/clientSettingsStore.ts'
import { createClientStore } from '../_shared/adapters/clientStore.ts'
import { createEventSettingsStore } from '../_shared/adapters/eventSettingsStore.ts'
import { createCustomerViewStore } from '../_shared/adapters/customerViewStore.ts'
import { createPhotoGeneration } from '../_shared/adapters/photoStore.ts'
import { createPersonChannelStore } from '../_shared/adapters/personChannelStore.ts'
import { createPriceStore } from '../_shared/adapters/priceStore.ts'
import { createProductStore } from '../_shared/adapters/productStore.ts'
import { createRoleStore } from '../_shared/adapters/roleStore.ts'
import { createRouteStore } from '../_shared/adapters/routeStore.ts'
import { createTeamStore } from '../_shared/adapters/teamStore.ts'
import { type Action, type Caller, serveUseCases } from '../_shared/server.ts'
import { readBrandFromWebsite } from '../_shared/use-cases/brandFromSite.ts'
import { type AddressLookup, checkAddress, type LookupAllowance, pickAddress, suggestAddresses } from '../_shared/use-cases/addresses.ts'
import { clientSettings, type ClientSettingsStore, saveClientPayments, saveClientSettings, saveLocationSettings, saveSigningChoices } from '../_shared/use-cases/clientSettings.ts'
import { type CustomerViewStore, seeAsCustomer } from '../_shared/use-cases/customerView.ts'
import { type EventSettingsStore, readEventSettings, saveEventSettings, saveTellEveryone } from '../_shared/use-cases/eventSettings.ts'
import { changeCustomer, clientDetail, type ClientStore, inviteCustomer, listClients, saveClient, saveLocation } from '../_shared/use-cases/clients.ts'
import { type PersonChannelStore, setPersonChannels } from '../_shared/use-cases/personChannels.ts'
import { assignPriceList, importPrices, listPriceLists, priceListDetail, type PriceStore, removePriceList, savePriceList, setPrices } from '../_shared/use-cases/priceLists.ts'
import { importProducts, listProducts, type ProductStore, saveProduct, setProductPhoto } from '../_shared/use-cases/products.ts'
import { answerProductPhoto, generateProductPhoto, type PhotoGeneration } from '../_shared/use-cases/productPhotos.ts'
import { listRoles, removeRole, type RoleStore, saveRole, setLocationRole, setMemberRole } from '../_shared/use-cases/roles.ts'
import { listRoutes, moveStopForDay, removeRoute, type RouteStore, saveRoute, setDayDriver, setRouteStops } from '../_shared/use-cases/routes.ts'
import { changeSettings, readSettings, setBrandImage } from '../_shared/use-cases/settings.ts'
import { changeMember, inviteMember, listMembers, listPrinters, removePrinter, savePrinter, type TeamStore } from '../_shared/use-cases/team.ts'

const settings = (run: (store: ReturnType<typeof createSettingsStore>, input: unknown) => Promise<unknown>): Action => (caller, input) => run(createSettingsStore(caller), input)
const clients = (run: (store: ClientStore, input: unknown) => Promise<unknown>): Action => (caller: Caller, input) => run(createClientStore(caller), input)
const products = (run: (store: ProductStore, input: unknown) => Promise<unknown>): Action => (caller: Caller, input) => run(createProductStore(caller), input)
const photos = (run: (store: PhotoGeneration, input: unknown) => Promise<unknown>): Action => (caller: Caller, input) => run(createPhotoGeneration(caller), input)
const prices = (run: (store: PriceStore, input: unknown) => Promise<unknown>): Action => (caller: Caller, input) => run(createPriceStore(caller), input)
const ownSettings = (run: (store: ClientSettingsStore, input: unknown) => Promise<unknown>): Action => (caller: Caller, input) => run(createClientSettingsStore(caller), input)
const events = (run: (store: EventSettingsStore, input: unknown) => Promise<unknown>): Action => (caller: Caller, input) => run(createEventSettingsStore(caller), input)
const customerViews = (run: (store: CustomerViewStore, input: unknown) => Promise<unknown>): Action => (caller: Caller, input) => run(createCustomerViewStore(caller), input)
const roles = (run: (store: RoleStore, input: unknown) => Promise<unknown>): Action => (caller: Caller, input) => run(createRoleStore(caller), input)
const routes = (run: (store: RouteStore, input: unknown) => Promise<unknown>): Action => (caller: Caller, input) => run(createRouteStore(caller), input)
const addresses = (run: (lookup: AddressLookup, allowance: LookupAllowance, input: unknown) => Promise<unknown>): Action => (caller: Caller, input) =>
  run(createGoogleAddressLookup(businessPlacesKey(caller, Deno.env.get('GOOGLE_PLACES_KEY'))), createLookupAllowance(caller), input)
const channels = (run: (store: PersonChannelStore, input: unknown) => Promise<unknown>): Action => (caller: Caller, input) => run(createPersonChannelStore(caller), input)
const team = (run: (store: TeamStore, input: unknown) => Promise<unknown>): Action => (caller: Caller, input) => run(createTeamStore(caller), input)

serveUseCases('settings', {
  readSettings: settings((store) => readSettings(store)),
  changeSettings: settings(changeSettings),
  setBrandImage: settings(setBrandImage),
  readBrandFromWebsite: settings((store, input) => readBrandFromWebsite(store, createSiteReader(), input)),
  listMembers: team((store) => listMembers(store)),
  inviteMember: team(inviteMember),
  changeMember: team(changeMember),
  setPersonChannels: channels(setPersonChannels),
  listPrinters: team((store) => listPrinters(store)),
  savePrinter: team(savePrinter),
  removePrinter: team(removePrinter),
  listRoutes: routes((store) => listRoutes(store)),
  saveRoute: routes(saveRoute),
  removeRoute: routes(removeRoute),
  setRouteStops: routes(setRouteStops),
  setDayDriver: routes(setDayDriver),
  moveStopForDay: routes(moveStopForDay),
  listClients: clients((store) => listClients(store)),
  clientDetail: clients(clientDetail),
  saveClient: clients(saveClient),
  saveLocation: clients(saveLocation),
  inviteCustomer: clients(inviteCustomer),
  changeCustomer: clients(changeCustomer),
  clientSettings: ownSettings(clientSettings),
  saveClientSettings: ownSettings(saveClientSettings),
  saveLocationSettings: ownSettings(saveLocationSettings),
  saveSigningChoices: ownSettings(saveSigningChoices),
  saveClientPayments: ownSettings(saveClientPayments),
  readEventSettings: events(readEventSettings),
  saveEventSettings: events(saveEventSettings),
  saveTellEveryone: events(saveTellEveryone),
  listRoles: roles((store) => listRoles(store)),
  saveRole: roles(saveRole),
  removeRole: roles(removeRole),
  setMemberRole: roles(setMemberRole),
  setLocationRole: roles(setLocationRole),
  seeAsCustomer: customerViews(seeAsCustomer),
  listProducts: products((store) => listProducts(store)),
  saveProduct: products(saveProduct),
  importProducts: products(importProducts),
  setProductPhoto: products(setProductPhoto),
  generateProductPhoto: photos(generateProductPhoto),
  answerProductPhoto: photos(answerProductPhoto),
  listPriceLists: prices((store) => listPriceLists(store)),
  priceListDetail: prices(priceListDetail),
  savePriceList: prices(savePriceList),
  removePriceList: prices(removePriceList),
  setPrices: prices(setPrices),
  importPrices: prices(importPrices),
  assignPriceList: prices(assignPriceList),
  suggestAddresses: addresses(suggestAddresses),
  pickAddress: addresses(pickAddress),
  checkAddress: addresses(checkAddress),
})
