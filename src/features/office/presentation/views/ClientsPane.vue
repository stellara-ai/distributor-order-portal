<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import type { CheckedAddress } from '@core/address'
import { RefusedError } from '@core/orderInput'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useRegion } from '@/shared/region'
import SearchField from '@/shared/SearchField.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import { isNotAllowed } from '@/shared/notAllowed'
import { useAddressFinder } from '../../data/addressFinder'
import { useClientChange, useClientsQuery } from '../../data/queries'
import ClientForm from '../components/clients/ClientForm.vue'
import { vListKeys } from '@/shared/listKeys'

/**
 * Negocio, Clientes: each client with how many locations and people it has, opening its page; a
 * new one; and, once the list is long, a search in the full-screen drawer.
 */
const { t } = useI18n()
const router = useRouter()
const clients = useClientsQuery()
const addressFinder = useAddressFinder()
const { region, retry } = useRegion(clients)
const change = useClientChange()
const form = useTemplateRef('form')
const finder = useTemplateRef('finder')
const error = ref<string>()
const query = ref('')

const found = computed(() => {
  const words = query.value.trim().toLocaleLowerCase()
  return (clients.data.value ?? []).filter((client) => !words || client.name.toLocaleLowerCase().includes(words))
})

function save(client: { name: string; billingAddress: string[]; billingPlace: CheckedAddress | null; language: 'en' | 'es' | null; active: boolean }) {
  change.mutate(
    { kind: 'client', ...client },
    {
      onSuccess(id) {
        error.value = undefined
        form.value?.close()
        if (id) void router.push({ name: 'office-client', params: { clientId: id } })
      },
      onError: (failure) => (error.value = isNotAllowed(failure) ? t('common.notAllowed') : failure instanceof RefusedError && failure.refusal === 'invalid' ? t('businessSettings.clients.nameTaken') : t('businessSettings.clients.notSaved')),
    },
  )
}
const counts = (client: { locations: number; people: number }) =>
  `${t('businessSettings.clients.locationsCount', { n: client.locations }, client.locations)}${t('order.summary.separator')}${t('businessSettings.clients.peopleCount', { n: client.people }, client.people)}`
</script>

<template>
  <div class="px-4 py-3.5">
    <button v-if="(clients.data.value?.length ?? 0) > 8" type="button" class="raised pressable mb-3 flex min-h-12 w-full items-center gap-2 rounded-lg border border-key-edge bg-key px-3 text-muted active:bg-tap" @click="(query = ''), finder?.open()">
      <AppIcon name="search" :size="20" />{{ t('businessSettings.clients.search') }}
    </button>
    <AsyncRegion :region="region" :count="3" @retry="retry">
      <p v-if="clients.data.value?.length === 0" class="mb-3 text-muted">{{ t('businessSettings.clients.empty') }}</p>
      <ul v-list-keys v-else class="divide-y divide-line rounded-lg border border-line">
        <li v-for="client in clients.data.value" :key="client.id">
          <RouterLink :to="{ name: 'office-client', params: { clientId: client.id } }" class="pressable flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-well active:bg-tap">
            <span class="min-w-0 flex-1">
              <span class="block font-semibold [overflow-wrap:anywhere]">{{ client.name }}</span>
              <span class="block text-sm text-muted">{{ counts(client) }}</span>
            </span>
            <span v-if="!client.active" class="shrink-0 rounded-md bg-well px-2 py-0.5 text-sm font-semibold text-muted">{{ t('businessSettings.clients.inactive') }}</span>
            <AppIcon name="chevron-right" :size="18" class="shrink-0 text-muted" />
          </RouterLink>
        </li>
      </ul>
    </AsyncRegion>
    <button type="button" class="raised pressable mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-key-edge bg-key font-semibold active:bg-tap" @click="(error = undefined), form?.open()">
      <AppIcon name="plus" :size="20" />{{ t('businessSettings.clients.add') }}
    </button>

    <ClientForm ref="form" :finder="addressFinder" :saving="change.isPending.value" :error="error" @save="save" />
    <SheetDialog ref="finder" :title="t('businessSettings.clients.search')" search>
      <template #pinned>
        <div class="px-4 pt-1 pb-3"><SearchField v-model="query" :label="t('businessSettings.clients.searchClients')" :placeholder="t('businessSettings.clients.searchClients')" /></div>
      </template>
      <p v-if="found.length === 0" class="min-h-40 px-4 py-8 text-center text-muted [overflow-wrap:anywhere]" role="status">{{ t('order.noMatches', { query: query.trim() }) }}</p>
      <ul v-list-keys v-else class="min-h-40 border-t border-line pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
        <li v-for="client in found" :key="client.id" class="border-b border-line">
          <RouterLink :to="{ name: 'office-client', params: { clientId: client.id } }" class="pressable flex min-h-14 w-full items-center gap-3 px-4 py-2 hover:bg-well active:bg-well">
            <span class="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{{ client.name }}</span>
            <span class="shrink-0 text-sm text-muted">{{ counts(client) }}</span>
          </RouterLink>
        </li>
      </ul>
    </SheetDialog>
  </div>
</template>
