<script setup lang="ts">
import { computed, onScopeDispose, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { RefusedError } from '@core/orderInput'
import { isShown, resolve, type SectionId, sectionStates, type SettingKey, settingSpecs, setupProgress } from '@core/settings'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useRegion } from '@/shared/region'
import { useDesk } from '@/shared/useDesk'
import { isNotAllowed } from '@/shared/notAllowed'
import { useAddressFinder } from '../../data/addressFinder'
import { useChangeSettings, useMembersQuery, useOfficeSessionQuery, useOpeningBalanceQuery, usePrinterEntriesQuery, useClientsQuery, useRolesQuery, useRoutesQuery, useSettingsQuery } from '../../data/queries'
import { usePriceListsQuery } from '../../data/priceQueries'
import { useProductsQuery } from '../../data/productQueries'
import { sectionsFor, type SettingEdit } from '../../model/settings'
import BusinessSettings from '../components/settings/BusinessSettings.vue'
import ConfirmChange from '../components/settings/ConfirmChange.vue'
import CustomersSeeSettings from '../components/settings/CustomersSeeSettings.vue'
import DeliverySettings from '../components/settings/DeliverySettings.vue'
import DriverSettings from '../components/settings/DriverSettings.vue'
import EventsPane from './EventsPane.vue'
import OrderSettings from '../components/settings/OrderSettings.vue'
import InvoiceSettings from '../components/settings/InvoiceSettings.vue'
import NoticeSettings from '../components/settings/NoticeSettings.vue'
import PaymentSettings from '../components/settings/PaymentSettings.vue'
import SettingsNav from '../components/settings/SettingsNav.vue'
import SigningSettings from '../components/settings/SigningSettings.vue'
import SetupCard from '../components/settings/SetupCard.vue'
import BrandPane from './BrandPane.vue'
import OfficeLayout from './OfficeLayout.vue'
import PrintersPane from './PrintersPane.vue'
import PricesPane from './PricesPane.vue'
import ProductsPane from './ProductsPane.vue'
import ClientsPane from './ClientsPane.vue'
import RolesPane from './RolesPane.vue'
import RoutesPane from './RoutesPane.vue'
import UsersPane from './UsersPane.vue'
import { useSettingWords } from './useSettingWords'

/**
 * The business's settings. On a desk, the sections on the left (with the setup card while setup
 * is unfinished) and the open one beside them; on a phone, the list, then one section. Plain
 * changes save as they are made; one about money or numbering shows what will change first.
 */
const props = defineProps<{ section?: string }>()

const { t } = useI18n()
const addressFinder = useAddressFinder()
const desk = useDesk()
const router = useRouter()
const settings = useSettingsQuery()
const { region, retry } = useRegion(settings)
const changing = useChangeSettings()
const words = useSettingWords()

/** The sections built so far, in the order they are listed. */
const office = useOfficeSessionQuery()
/** Those the person may open: each asks its own permission. */
const built = computed<SectionId[]>(() => sectionsFor<SectionId>(['business', 'brand', 'orders', 'invoices', 'payments', 'deliveries', 'users', 'roles', 'clients', 'routes', 'products', 'prices', 'printers', 'events', 'notices', 'clientsSee', 'signing', 'drivers'], office.data.value?.permissions ?? []))
const members = useMembersQuery()
const printers = usePrinterEntriesQuery()
const routes = useRoutesQuery()
const clients = useClientsQuery()
const roleList = useRolesQuery()
/** Who may be sent statement copies: the people whose role opens the office. */
const officePeople = computed(() => {
  const opens = new Set((roleList.data.value ?? []).filter((role) => role.permissions.includes('office.open')).map((role) => role.id))
  return (members.data.value ?? []).filter((member) => opens.has(member.roleId)).map(({ id, name }) => ({ id, name }))
})
const productBook = useProductsQuery(computed(() => built.value.includes('products')))
const priceLists = usePriceListsQuery(computed(() => built.value.includes('prices')))
/** Kitchens on no route are the office's to-do once there are routes. */
const routeCounts = computed(() => {
  const book = routes.data.value
  if (!book) return undefined
  const placed = new Set(book.routes.flatMap((route) => route.stops))
  return { count: book.routes.length, unrouted: book.routes.length === 0 ? 0 : book.locations.filter((location) => !placed.has(location.id)).length }
})

const values = computed(() => ({ business: settings.data.value?.values ?? {} }))
const get = (key: SettingKey) => resolve(values.value, key)
const shown = (key: SettingKey) => isShown(values.value, key)
const states = computed(() => sectionStates(values.value, settings.data.value?.facts ?? { officeUsers: 0 }))
const progress = computed(() => setupProgress(states.value))

// Someone who keeps none of these goes back to where their work starts.
watch(
  () => office.data.value && built.value.length === 0,
  (none) => none && void router.replace({ name: 'home' }),
  { immediate: true },
)

const current = computed<SectionId | undefined>(() => {
  const asked = built.value.find((id) => id === props.section)
  if (asked) return asked
  // On a desk a section is always open: the next one setup needs, else the first.
  if (!desk.value) return undefined
  const next = progress.value.next?.section
  return next && built.value.includes(next) ? next : built.value[0]
})
/** Under Payments: whether the opening balance is set, and as of when. */
const mayOpening = computed(() => (office.data.value?.permissions ?? []).includes('payments.manage'))
const opening = useOpeningBalanceQuery(computed(() => current.value === 'payments' && mayOpening.value))

const items = computed(() =>
  built.value.map((id) => ({
    id,
    label: words.section(id),
    summary: words.summary(id, get, { people: members.data.value?.length, printer: printers.data.value?.find((item) => item.isDefault)?.name, ...(routeCounts.value ? { routes: routeCounts.value } : {}), ...(clients.data.value ? { clients: clients.data.value.length } : {}), ...(roleList.data.value ? { roles: roleList.data.value.length } : {}), ...(productBook.data.value ? { products: productBook.data.value.products } : {}), ...(priceLists.data.value ? { priceLists: priceLists.data.value.length } : {}) }),
    needed: (states.value.find((state) => state.id === id)?.missing.length ?? 0) > 0 || (id === 'routes' && (routeCounts.value?.unrouted ?? 0) > 0) || (id === 'products' && (productBook.data.value?.products.some((product) => product.itemCode === null) ?? false)),
  })),
)
const nextStep = computed(() => {
  const next = progress.value.next
  if (!next || !built.value.includes(next.section)) return undefined
  return { label: next.key ? words.setting(next.key) : words.section(next.section), to: { name: 'office-settings-section', params: { section: next.section } } }
})

// Saving: a plain change at once; one about money or numbering after "Save this change?".
const saved = ref<SettingKey>()
const errors = ref<Partial<Record<SettingKey, string>>>({})
const pending = ref<SettingEdit[]>([])
const confirm = useTemplateRef('confirm')
let savedTimer: ReturnType<typeof setTimeout> | undefined
onScopeDispose(() => clearTimeout(savedTimer))

function save(changes: SettingEdit[]) {
  errors.value = {}
  if (changes.some(({ key }) => settingSpecs[key].risky)) {
    pending.value = changes
    confirm.value?.open()
    return
  }
  send(changes, false)
}

function send(changes: SettingEdit[], confirmed: boolean) {
  const [first] = changes
  changing.mutate(
    { changes, confirmed },
    {
      onSuccess() {
        saved.value = first?.key
        clearTimeout(savedTimer)
        savedTimer = setTimeout(() => (saved.value = undefined), 2500)
      },
      onError(error) {
        if (!first) return
        const refusal = error instanceof RefusedError ? error.refusal : undefined
        errors.value = { [first.key]: isNotAllowed(error) ? t('common.notAllowed') : refusal === 'number_used' ? (first.key === 'orders.nextNumber' ? t('businessSettings.errors.orderNumberUsed') : t('businessSettings.errors.numberUsed')) : refusal === 'invalid' ? t('businessSettings.errors.invalid') : t('businessSettings.errors.notSaved') }
      },
    },
  )
}

function confirmed() {
  confirm.value?.close()
  send(pending.value, true)
  pending.value = []
}
const confirmRows = computed(() => pending.value.map(({ key, value }) => ({ label: words.setting(key), from: words.value(key, get(key)), to: words.value(key, value) })))

const back = computed(() => (!desk.value && current.value ? { name: 'office-settings' } : { name: 'office-inbox' }))
const title = computed(() => (!desk.value && current.value ? words.section(current.value) : t('businessSettings.title')))
</script>

<template>
  <OfficeLayout :title="title" :back="back">
    <div class="ui-under-top-bar desk:h-full desk:overflow-y-auto">
      <div class="mx-auto max-w-6xl px-4 pt-4 pb-[calc(var(--shadow-room)+env(safe-area-inset-bottom,0px))] desk:px-6 desk:pt-6">
        <AsyncRegion :region="region" shape="form" @retry="retry">
        <div class="desk:grid desk:grid-cols-[20rem_minmax(0,1fr)] desk:items-start desk:gap-6">
          <!-- The list: always on a desk; on a phone, until a section is opened. -->
          <div v-if="desk || !current" class="space-y-4 desk:sticky desk:top-(--top-bar-room)">
            <SetupCard v-if="progress.done < progress.total" :done="progress.done" :total="progress.total" :next="nextStep" />
            <SettingsNav :items="items" :current="desk ? current : undefined" />
          </div>

          <section v-if="current" class="@container/settings" :class="current === 'events' ? 'max-w-[56rem]' : 'max-w-[44rem]'" :aria-labelledby="`settings-${current}`">
            <header class="mb-3 desk:mb-4">
              <h2 :id="`settings-${current}`" class="text-xl font-bold max-desk:sr-only">{{ words.section(current) }}</h2>
              <p class="mt-0.5 text-muted">{{ words.about(current) }}</p>
            </header>
            <div class="ui-card overflow-hidden rounded-lg">
              <BusinessSettings v-if="current === 'business'" :finder="addressFinder" :get="get" :saved="saved" :errors="errors" @save="save" />
              <BrandPane v-else-if="current === 'brand'" :get="get" :saved="saved" :errors="errors" @save="save" />
              <OrderSettings v-else-if="current === 'orders'" :get="get" :saved="saved" :errors="errors" @save="save" />
              <InvoiceSettings v-else-if="current === 'invoices'" :get="get" :shown="shown" :saved="saved" :errors="errors" @save="save" />
              <PaymentSettings v-else-if="current === 'payments'" :get="get" :saved="saved" :errors="errors" :people="officePeople" :opening="opening.data.value" :may-opening="mayOpening" @save="save" />
              <DeliverySettings v-else-if="current === 'deliveries'" :get="get" :saved="saved" :errors="errors" @save="save" />
              <UsersPane v-else-if="current === 'users'" />
              <RolesPane v-else-if="current === 'roles'" />
              <ClientsPane v-else-if="current === 'clients'" />
              <RoutesPane v-else-if="current === 'routes'" />
              <ProductsPane v-else-if="current === 'products'" />
              <PricesPane v-else-if="current === 'prices'" />
              <PrintersPane v-else-if="current === 'printers'" :get="get" :saved="saved" @save="save" />
              <EventsPane v-else-if="current === 'events'" :place="{}" />
              <NoticeSettings v-else-if="current === 'notices'" :get="get" :saved="saved" :errors="errors" @save="save" />
              <CustomersSeeSettings v-else-if="current === 'clientsSee'" :get="get" :saved="saved" :errors="errors" @save="save" />
              <SigningSettings v-else-if="current === 'signing'" :get="get" :saved="saved" :errors="errors" @save="save" />
              <DriverSettings v-else-if="current === 'drivers'" :get="get" :saved="saved" :errors="errors" @save="save" />
            </div>
          </section>
        </div>
        </AsyncRegion>
      </div>
    </div>
    <ConfirmChange ref="confirm" :rows="confirmRows" @save="confirmed" @keep="pending = []" />
  </OfficeLayout>
</template>
