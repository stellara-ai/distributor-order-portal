<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { RefusedError } from '@core/orderInput'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { isNotAllowed } from '@/shared/notAllowed'
import { useRegion } from '@/shared/region'
import { usePriceListsQuery, useSavePriceList } from '../../data/priceQueries'
import PriceListForm from '../components/prices/PriceListForm.vue'
import { vListKeys } from '@/shared/listKeys'

/**
 * Negocio, Precios: each price list, the one new clients start with marked, how many products it
 * prices and who orders at it; each opens on its own page, and a new one starts empty or as a copy.
 */
const { t } = useI18n()
const router = useRouter()
const lists = usePriceListsQuery()
const { region, retry } = useRegion(lists)
const saving = useSavePriceList()
const form = useTemplateRef('form')
const error = ref<string>()

const all = computed(() => lists.data.value ?? [])
const who = (list: (typeof all.value)[number]) => [...list.clients.map((client) => client.name), ...list.locations.map((location) => location.name)].join(', ')

function save(list: { id?: string; name: string; copyFrom?: string; isDefault: boolean }) {
  saving.mutate(list, {
    onSuccess(id) {
      error.value = undefined
      form.value?.close()
      void router.push({ name: 'office-price-list', params: { listId: id } })
    },
    onError: (failure) => (error.value = isNotAllowed(failure) ? t('common.notAllowed') : failure instanceof RefusedError && failure.refusal === 'invalid' ? t('businessSettings.prices.nameTaken') : t('businessSettings.prices.notSaved')),
  })
}
</script>

<template>
  <div class="px-4 py-3.5">
    <AsyncRegion :region="region" :count="2" @retry="retry">
      <p v-if="all.length === 0" class="mb-3 text-muted">{{ t('businessSettings.prices.none') }}</p>
      <ul v-list-keys v-else class="divide-y divide-line overflow-hidden rounded-lg border border-line">
        <li v-for="list in all" :key="list.id">
          <RouterLink :to="{ name: 'office-price-list', params: { listId: list.id } }" class="pressable flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-well active:bg-tap">
            <span class="min-w-0 flex-1">
              <span class="flex flex-wrap items-center gap-x-2">
                <span class="font-semibold [overflow-wrap:anywhere]">{{ list.name }}</span>
                <span v-if="list.isDefault" class="rounded-full bg-well px-2 py-0.5 text-xs font-semibold">{{ t('businessSettings.prices.defaultShort') }}</span>
              </span>
              <span class="block text-sm text-muted [overflow-wrap:anywhere]">
                {{ t('businessSettings.prices.priced', list.priced) }}<template v-if="who(list)">{{ t('order.summary.separator') }}{{ who(list) }}</template>
              </span>
            </span>
            <AppIcon name="chevron-right" :size="18" class="shrink-0 text-muted" />
          </RouterLink>
        </li>
      </ul>
    </AsyncRegion>
    <button type="button" class="raised pressable mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-key-edge bg-key font-semibold active:bg-tap" @click="(error = undefined), form?.open()">
      <AppIcon name="plus" :size="20" />{{ t('businessSettings.prices.add') }}
    </button>
    <PriceListForm ref="form" :lists="all.map(({ id, name }) => ({ id, name }))" :saving="saving.isPending.value" :error="error" @save="save" />
  </div>
</template>
