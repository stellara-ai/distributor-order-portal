<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { RefusedError } from '@core/orderInput'
import AsyncButton from '@/shared/AsyncButton.vue'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { openCustomerView } from '@/shared/customerView'
import { isNotAllowed } from '@/shared/notAllowed'
import { useRegion } from '@/shared/region'
import { useAddressFinder } from '../../data/addressFinder'
import { signingRules } from '@core/signing'
import { useClientSettingsQuery, useSaveClientSettings, useSaveSigningChoices } from '../../data/clientSettingsQueries'
import { useAssignPriceList, usePriceListsQuery } from '../../data/priceQueries'
import { useClientChange, useClientQuery, useSeeAsCustomer } from '../../data/queries'
import type { ClientChange } from '../../model/clients'
import LocationForm from '../components/clients/LocationForm.vue'
import LocationSettings from '../components/clients/LocationSettings.vue'
import SigningChoices from '../components/settings/SigningChoices.vue'
import OfficeLayout from './OfficeLayout.vue'

/**
 * One location of a client on a page of its own: its name, address, contacts, the emails that also
 * hear of its orders, its price list and whether it is active (Save in the bar); then, once saved,
 * its own settings, each saved as it is tapped. A new one at "new". Saved, it goes back to its
 * client with the location chosen. A saved one can be seen as its people see it (See as customer),
 * view only, recorded (owner, 2026-12-06).
 */
const props = defineProps<{ clientId: string; locationId: string }>()
const { t } = useI18n()
const router = useRouter()
const detail = useClientQuery(computed(() => props.clientId))
const { region, retry } = useRegion(detail)
const change = useClientChange()
const assign = useAssignPriceList()
const priceLists = usePriceListsQuery()
const lists = computed(() => (priceLists.data.value ?? []).map(({ id, name }) => ({ id, name })))
const finder = useAddressFinder()
const own = useClientSettingsQuery(computed(() => props.clientId))
const saveOwn = useSaveClientSettings(computed(() => props.clientId))

const isNew = computed(() => props.locationId === 'new')
const location = computed(() => (isNew.value ? undefined : detail.data.value?.locations.find((item) => item.id === props.locationId)))
const ownLocation = computed(() => own.data.value?.locations.find((place) => place.id === props.locationId))
/** How its client's invoices are signed: what the location follows until it answers for itself. */
const clientSigning = computed(() => own.data.value && signingRules(own.data.value.defaults.signing, own.data.value.client.signing))
const saveSigning = useSaveSigningChoices(computed(() => props.clientId))
const signingError = ref<string>()
function keepSigning(choices: Parameters<typeof saveSigning.mutate>[0]['own']) {
  signingError.value = undefined
  saveSigning.mutate({ locationId: props.locationId, own: choices }, { onError: (failure) => (signingError.value = isNotAllowed(failure) ? t('common.notAllowed') : t('businessSettings.clients.notSaved')) })
}
const error = ref<string>()
const ownError = ref<string>()
const checking = ref(false)

const back = computed(() => ({ name: 'office-client', params: { clientId: props.clientId }, query: location.value ? { chosen: location.value.id } : {} }))

async function save(place: Omit<Extract<ClientChange, { kind: 'location' }>, 'kind' | 'clientId'>, listId: string | null) {
  error.value = undefined
  try {
    const saved = await change.mutateAsync({ kind: 'location', clientId: props.clientId, ...place })
    const id = place.id ?? saved
    const before = location.value?.priceListId ?? null
    if (id && listId !== before) await assign.mutateAsync({ target: { locationId: id }, listId })
    await router.replace({ name: 'office-client', params: { clientId: props.clientId }, query: id ? { chosen: id } : {} })
  } catch (failure) {
    error.value = isNotAllowed(failure) ? t('common.notAllowed') : failure instanceof RefusedError && failure.refusal === 'invalid' ? t('businessSettings.clients.nameTaken') : t('businessSettings.clients.notSaved')
  }
}
function keepOwn(answers: Omit<Parameters<typeof saveOwn.mutate>[0], 'locationId'>) {
  ownError.value = undefined
  saveOwn.mutate({ locationId: props.locationId, ...answers } as Parameters<typeof saveOwn.mutate>[0], { onError: (failure) => (ownError.value = isNotAllowed(failure) ? t('common.notAllowed') : t('businessSettings.clients.notSaved')) })
}
const route = useRoute()
const seeing = useSeeAsCustomer()
const seeError = ref<string>()
function seeAsCustomer() {
  seeError.value = undefined
  seeing.mutate(props.locationId, {
    onSuccess: (view) => openCustomerView({ ...view, back: router.resolve(route.fullPath).href }),
    onError: (failure) => (seeError.value = isNotAllowed(failure) ? t('common.notAllowed') : t('customerView.failed')),
  })
}
const title = computed(() => (isNew.value ? t('businessSettings.clients.locationNew') : (location.value?.name ?? t('businessSettings.clients.locationEdit'))))
</script>

<template>
  <OfficeLayout :title="title" :back="back">
    <div class="mx-auto w-full max-w-[44rem] space-y-4 px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] desk:px-6 desk:pt-6 desk:pb-28">
      <AsyncRegion :region="region" shape="form" @retry="retry">
        <p v-if="!isNew && !location" class="py-10 text-center text-muted">{{ t('businessSettings.clients.locationGone') }}</p>
        <template v-else>
          <LocationForm id="location-form" class="ui-card rounded-lg p-4 desk:p-5" :location="location" :lists="lists" :finder="finder" :error="error" @save="save" @checking="checking = $event" />
          <!-- A location already saved has its own settings too, each saved as it is tapped. -->
          <section v-if="location && own.data.value && ownLocation" class="ui-card mt-4 overflow-hidden rounded-lg p-4 desk:p-5">
            <LocationSettings :defaults="own.data.value.defaults" :own="ownLocation" :saving="saveOwn.isPending.value" :error="ownError" @change="keepOwn" />
          </section>
          <section v-if="location && ownLocation && clientSigning" class="ui-card mt-4 rounded-lg p-4 desk:p-5">
            <h3 class="quiet-label">{{ t('signingSettings.title') }}</h3>
            <SigningChoices :above="clientSigning" :own="ownLocation.signing" :disabled="saveSigning.isPending.value" @change="keepSigning" />
            <p v-if="signingError" class="text-sm font-semibold text-problem" role="alert">{{ signingError }}</p>
          </section>
          <RouterLink v-if="location" :to="{ name: 'office-location-events', params: { clientId, locationId: location.id } }" class="ui-card pressable mt-4 flex min-h-14 w-full items-center gap-3 rounded-lg px-4 py-2 text-left active:bg-tap">
            <span class="min-w-0 flex-1">
              <span class="block font-semibold">{{ t('events.open') }}</span>
              <span class="block text-sm text-muted">{{ t('events.openHint') }}</span>
            </span>
            <AppIcon name="chevron-right" :size="18" class="shrink-0 text-muted" />
          </RouterLink>
          <section v-if="location" class="ui-card mt-4 rounded-lg p-4 desk:p-5">
            <p class="font-semibold">{{ t('customerView.title') }}</p>
            <p class="mt-0.5 text-sm text-muted">{{ t('customerView.about') }}</p>
            <AsyncButton class="raised pressable mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-key-edge bg-key font-semibold active:bg-tap disabled:opacity-60" :busy="seeing.isPending.value" :label="t('customerView.open')" :busy-label="t('customerView.opening')" @click="seeAsCustomer">
              <AppIcon name="store" :size="20" />{{ t('customerView.open') }}
            </AsyncButton>
            <p v-if="seeError" class="mt-2 text-sm font-semibold text-problem" role="alert">{{ seeError }}</p>
          </section>
        </template>
      </AsyncRegion>
    </div>
    <template v-if="isNew || location" #bar>
      <AsyncButton type="submit" form="location-form" class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60" :busy="change.isPending.value || assign.isPending.value || checking" :label="t('businessSettings.clients.save')" :busy-label="t('common.saving')" />
    </template>
  </OfficeLayout>
</template>
