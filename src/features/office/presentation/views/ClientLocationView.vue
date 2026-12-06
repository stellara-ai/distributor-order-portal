<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { RefusedError } from '@core/orderInput'
import AsyncButton from '@/shared/AsyncButton.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { isNotAllowed } from '@/shared/notAllowed'
import { useRegion } from '@/shared/region'
import { useAddressFinder } from '../../data/addressFinder'
import { useClientSettingsQuery, useSaveClientSettings } from '../../data/clientSettingsQueries'
import { useAssignPriceList, usePriceListsQuery } from '../../data/priceQueries'
import { useClientChange, useClientQuery } from '../../data/queries'
import type { ClientChange } from '../../model/clients'
import LocationForm from '../components/clients/LocationForm.vue'
import LocationSettings from '../components/clients/LocationSettings.vue'
import OfficeLayout from './OfficeLayout.vue'

/**
 * One location of a client on a page of its own: its name, address, contacts, the emails that also
 * hear of its orders, its price list and whether it is active (Save in the bar); then, once saved,
 * its own settings, each saved as it is tapped. A new one at "new". Saved, it goes back to its
 * client with the location chosen.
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
        </template>
      </AsyncRegion>
    </div>
    <template v-if="isNew || location" #bar>
      <AsyncButton type="submit" form="location-form" class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60" :busy="change.isPending.value || assign.isPending.value || checking" :label="t('businessSettings.clients.save')" :busy-label="t('common.saving')" />
    </template>
  </OfficeLayout>
</template>
