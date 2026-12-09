<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { RefusedError } from '@core/orderInput'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useRegion } from '@/shared/region'
import { useFormat } from '@/shared/format'
import { isNotAllowed } from '@/shared/notAllowed'
import SheetDialog from '@/shared/SheetDialog.vue'
import { useAssignPriceList, usePriceListsQuery } from '../../data/priceQueries'
import { useAddressFinder } from '../../data/addressFinder'
import { useClientSettingsQuery, useSaveClientSettings, useSaveSigningChoices } from '../../data/clientSettingsQueries'
import InheritedChoice from '../components/settings/InheritedChoice.vue'
import SigningChoices from '../components/settings/SigningChoices.vue'
import { useClientBalanceQuery, useClientChange, useClientQuery, useOfficeSessionQuery } from '../../data/queries'
import type { ClientChange } from '../../model/clients'
import ClientForm from '../components/clients/ClientForm.vue'
import PriceListChoice from '../components/clients/PriceListChoice.vue'
import ClientBillingSetup from './ClientBillingSetup.vue'
import ClientFeatures from './ClientFeatures.vue'
import OfficeLayout from './OfficeLayout.vue'
import { usePersonRoles } from './usePersonRoles'

/**
 * One client: its details (pressed to change them), its locations (each opens to change it, and a
 * new one), and its people, who sign in to order (each opens to change or remove them, and a new
 * one, who can sign in at once with the email given).
 */
const props = defineProps<{ clientId: string }>()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const detail = useClientQuery(computed(() => props.clientId))
const { region, retry } = useRegion(detail)
const change = useClientChange()
const personRoles = usePersonRoles()
const clientForm = useTemplateRef('clientForm')
const listSheet = useTemplateRef('listSheet')
const assign = useAssignPriceList()
const priceLists = usePriceListsQuery()
const lists = computed(() => (priceLists.data.value ?? []).map(({ id, name }) => ({ id, name })))
const listName = (id: string | null | undefined) => lists.value.find((list) => list.id === id)?.name
// The client's own settings, and the open location's, each saved as it is tapped.
const finder = useAddressFinder()
const own = useClientSettingsQuery(computed(() => props.clientId))
const saveOwn = useSaveClientSettings(computed(() => props.clientId))
const ownError = ref<string>()
const ownFailed = (failure: unknown) => (ownError.value = isNotAllowed(failure) ? t('common.notAllowed') : t('businessSettings.clients.notSaved'))
const keepOwn = (change: Parameters<typeof saveOwn.mutate>[0]) => ((ownError.value = undefined), saveOwn.mutate(change, { onError: ownFailed }))
const saveSigning = useSaveSigningChoices(computed(() => props.clientId))
const keepSigning = (own: Parameters<typeof saveSigning.mutate>[0]['own']) => ((ownError.value = undefined), saveSigning.mutate({ locationId: null, own }, { onError: ownFailed }))
const error = ref<string>()
const copied = ref(false)
/** A location or person opens on its own page; back here, the one last opened is chosen, and a person just added is announced. */
const chosen = computed(() => (typeof route.query.chosen === 'string' ? route.query.chosen : undefined))
const added = computed(() => {
  const person = typeof route.query.added === 'string' ? detail.data.value?.people.find((item) => item.id === route.query.added) : undefined
  return person ? { name: person.name, email: person.email } : undefined
})
const openLocation = (id: string) => void router.push({ name: 'office-client-location', params: { clientId: props.clientId, locationId: id } })
const openPerson = (id: string) => void router.push({ name: 'office-client-person', params: { clientId: props.clientId, personId: id } })

const data = computed(() => detail.data.value)
const placeNames = computed(() => (data.value?.locations ?? []).map(({ id, name }) => ({ id, name })))
const where = (person: { all: boolean; locations: string[] }) =>
  person.all ? t('businessSettings.clients.allLocations') : placeNames.value.filter((place) => person.locations.includes(place.id)).map((place) => place.name).join(', ')

function failed(clientChange: ClientChange, failure: unknown) {
  const refusal = failure instanceof RefusedError ? failure.refusal : undefined
  error.value = isNotAllowed(failure)
    ? t('common.notAllowed')
    : refusal === 'last_manager'
      ? t('businessSettings.roles.lastManager')
      : refusal !== 'invalid'
        ? t('businessSettings.clients.notSaved')
        : clientChange.kind === 'invite'
          ? t('businessSettings.clients.already')
          : t('businessSettings.clients.nameTaken')
}
/** Saves the client's own details; the form stays open on a failure. */
async function save(clientChange: ClientChange, done: () => void) {
  try {
    await change.mutateAsync(clientChange)
    error.value = undefined
    done()
  } catch (failure) {
    failed(clientChange, failure)
  }
}
const run = (clientChange: ClientChange, done: () => void) => void save(clientChange, done)
const chooseList = (listId: string | null) => listId && assign.mutate({ target: { clientId: props.clientId }, listId }, { onSuccess: () => listSheet.value?.close(), onError: (failure) => failed({ kind: 'client', name: '', billingAddress: [], billingPlace: null, language: null, active: true }, failure) })
async function copyLink() {
  await navigator.clipboard.writeText(`${location.origin}/sign-in`)
  copied.value = true
}
// Its money is kept in Payments; here, what it owes in one line, for whoever keeps payments, and its billing setup.
const session = useOfficeSessionQuery()
const keepsPayments = computed(() => session.data.value?.permissions.includes('payments.manage') ?? false)
const balance = useClientBalanceQuery(computed(() => (keepsPayments.value ? props.clientId : '')))
const format = useFormat()
const row = 'pressable flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-well active:bg-tap'
const addButton = 'raised pressable mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-key-edge bg-key font-semibold active:bg-tap'
</script>

<template>
  <OfficeLayout :title="data?.client.name ?? t('businessSettings.clients.back')" :back="{ name: 'office-settings-section', params: { section: 'clients' } }">
    <div class="mx-auto w-full max-w-[44rem] px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] desk:px-6 desk:pt-6">
      <AsyncRegion :region="region" shape="form" @retry="retry">
        <p v-if="!data" class="py-10 text-center text-muted">{{ t('businessSettings.clients.notFound') }}</p>
        <template v-else>
          <button type="button" class="ui-card pressable flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left active:bg-tap" @click="(error = undefined), clientForm?.open(data.client)">
            <span class="min-w-0 flex-1">
              <span class="block text-xl font-bold [overflow-wrap:anywhere]">{{ data.client.name }}</span>
              <span v-for="line in data.client.billingAddress" :key="line" class="block text-muted [overflow-wrap:anywhere]">{{ line }}</span>
              <span v-if="!data.client.active" class="mt-1 inline-block rounded-md bg-well px-2 py-0.5 text-sm font-semibold text-muted">{{ t('businessSettings.clients.inactive') }}</span>
            </span>
            <span class="flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-key-edge bg-key px-3 font-semibold"><AppIcon name="edit" :size="18" />{{ t('businessSettings.clients.edit') }}</span>
          </button>

          <button v-if="lists.length > 0" type="button" class="ui-card pressable mt-3 flex min-h-12 w-full items-center gap-3 rounded-lg px-4 py-2 text-left active:bg-tap" @click="(error = undefined), listSheet?.open()">
            <span class="min-w-0 flex-1 [overflow-wrap:anywhere]"><span class="text-muted">{{ t('businessSettings.prices.list') }}{{ t('order.summary.separator') }}</span><span class="font-semibold">{{ listName(data.client.priceListId) ?? t('businessSettings.prices.none') }}</span></span>
            <AppIcon name="chevron-right" :size="18" class="shrink-0 text-muted" />
          </button>

          <section v-if="own.data.value" class="ui-card mt-3 rounded-lg px-4 py-1">
            <InheritedChoice :label="t('businessSettings.own.clientSigns')" :hint="t('businessSettings.own.clientSignsHint')" :business="own.data.value.defaults.clientSigns" :value="own.data.value.client.clientSigns" :disabled="saveOwn.isPending.value" @choose="keepOwn({ clientSigns: $event })" />
            <SigningChoices :above="own.data.value.defaults.signing" :own="own.data.value.client.signing" :disabled="saveSigning.isPending.value" @change="keepSigning" />
            <p v-if="ownError" class="pb-2 text-sm font-semibold text-problem" role="alert">{{ ownError }}</p>
          </section>

          <ClientFeatures :client-id="clientId" />

          <RouterLink :to="{ name: 'office-client-events', params: { clientId } }" class="ui-card pressable mt-3 flex min-h-14 w-full items-center gap-3 rounded-lg px-4 py-2 text-left active:bg-tap">
            <span class="min-w-0 flex-1">
              <span class="block font-semibold">{{ t('events.open') }}</span>
              <span class="block text-sm text-muted">{{ t('events.openHint') }}</span>
            </span>
            <AppIcon name="chevron-right" :size="18" class="shrink-0 text-muted" />
          </RouterLink>

          <h2 class="quiet-label mt-6 mb-2">{{ t('office.clientMoney.title') }}</h2>
          <RouterLink v-if="balance.data.value" :to="{ name: 'office-payments-client', params: { clientId } }" class="ui-card pressable mb-3 flex min-h-14 w-full items-center gap-3 rounded-lg px-4 py-2 text-left active:bg-tap">
            <span class="tabular min-w-0 flex-1">
              <span class="block font-semibold">{{ balance.data.value.owedCents > 0 ? t('office.clientMoney.owes', { amount: format.money(balance.data.value.owedCents) }) : t('office.clientMoney.nothingOwed') }}</span>
              <span v-if="balance.data.value.overdueCents > 0" class="block text-sm font-semibold text-problem">{{ t('office.clientMoney.overdue', { amount: format.money(balance.data.value.overdueCents) }) }}</span>
            </span>
            <AppIcon name="chevron-right" :size="18" class="shrink-0 text-muted" />
          </RouterLink>
          <ClientBillingSetup :client-id="clientId" />

          <h2 class="quiet-label mt-6 mb-2">{{ t('businessSettings.clients.locations') }}</h2>
          <p v-if="data.locations.length === 0" class="text-muted">{{ t('businessSettings.clients.noLocations') }}</p>
          <ul v-else class="ui-card divide-y divide-line overflow-hidden rounded-lg">
            <li v-for="place in data.locations" :key="place.id">
              <button type="button" :class="[row, place.id === chosen ? 'ui-chosen' : '']" @click="openLocation(place.id)">
                <span class="min-w-0 flex-1">
                  <span class="block font-semibold [overflow-wrap:anywhere]">{{ place.name }}</span>
                  <span v-if="place.address[0]" class="block text-sm text-muted [overflow-wrap:anywhere]">{{ place.address[0] }}</span>
                  <span v-if="listName(place.priceListId)" class="block text-sm [overflow-wrap:anywhere]">{{ t('businessSettings.prices.list') }}{{ t('order.summary.separator') }}{{ listName(place.priceListId) }}</span>
                </span>
                <span v-if="!place.active" class="shrink-0 rounded-md bg-well px-2 py-0.5 text-sm font-semibold text-muted">{{ t('businessSettings.clients.inactive') }}</span>
                <AppIcon name="chevron-right" :size="18" class="shrink-0 text-muted" />
              </button>
            </li>
          </ul>
          <button type="button" :class="addButton" @click="openLocation('new')"><AppIcon name="plus" :size="20" />{{ t('businessSettings.clients.addLocation') }}</button>

          <h2 class="quiet-label mt-6 mb-2">{{ t('businessSettings.clients.people') }}</h2>
          <div v-if="added" class="ui-motion-enter mb-3 rounded-lg bg-ok-tint px-4 py-3 text-ok" role="status">
            <p class="font-semibold">{{ t('businessSettings.clients.added', added) }}</p>
            <button type="button" class="pressable mt-1 -ml-1 flex min-h-11 items-center gap-1.5 rounded-lg px-1 font-semibold underline underline-offset-4" @click="copyLink">
              <AppIcon :name="copied ? 'check' : 'copy'" :size="18" />{{ copied ? t('businessSettings.clients.copied') : t('businessSettings.clients.copyLink') }}
            </button>
          </div>
          <p v-if="data.people.length === 0" class="text-muted">{{ t('businessSettings.clients.noPeople') }}</p>
          <ul v-else class="ui-card divide-y divide-line overflow-hidden rounded-lg">
            <li v-for="person in data.people" :key="person.id">
              <button type="button" :class="[row, person.id === chosen ? 'ui-chosen' : '']" @click="openPerson(person.id)">
                <span class="min-w-0 flex-1">
                  <span class="block font-semibold [overflow-wrap:anywhere]">{{ person.name }}</span>
                  <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ person.email }}</span>
                  <span class="block text-sm [overflow-wrap:anywhere]">{{ [personRoles.roleName(person.roleId), where(person)].filter(Boolean).join(t('order.summary.separator')) }}</span>
                </span>
                <AppIcon name="chevron-right" :size="18" class="shrink-0 text-muted" />
              </button>
            </li>
          </ul>
          <button type="button" :class="addButton" :disabled="data.locations.length === 0" @click="openPerson('new')"><AppIcon name="plus" :size="20" />{{ t('businessSettings.clients.addPerson') }}</button>
        </template>
      </AsyncRegion>
    </div>

    <ClientForm ref="clientForm" :finder="finder" :saving="change.isPending.value" :error="error" @save="run({ kind: 'client', ...$event }, () => clientForm?.close())" />
    <SheetDialog ref="listSheet" :title="t('businessSettings.prices.list')">
      <div class="p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
        <PriceListChoice :lists="lists" :value="data?.client.priceListId ?? null" @choose="chooseList" />
        <p v-if="error" class="mt-2 text-sm font-semibold text-problem" role="alert">{{ error }}</p>
      </div>
    </SheetDialog>
  </OfficeLayout>
</template>
