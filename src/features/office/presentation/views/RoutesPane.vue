<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { RefusedError } from '@core/orderInput'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useRegion } from '@/shared/region'
import SheetDialog from '@/shared/SheetDialog.vue'
import { isNotAllowed } from '@/shared/notAllowed'
import { useRouteChange, useRoutesQuery } from '../../data/queries'
import RouteForm from '../components/routes/RouteForm.vue'
import { vListKeys } from '@/shared/listKeys'

/**
 * Negocio, Rutas: the kitchens on no route first, as the office's to-do (every driver sees their
 * orders until they are placed), then each route with its driver and stops, and a new one.
 */
const { t } = useI18n()
const router = useRouter()
const routes = useRoutesQuery()
const { region, retry } = useRegion(routes)
const change = useRouteChange()
const form = useTemplateRef('form')
const placing = useTemplateRef('placing')
const error = ref<string>()

const book = computed(() => routes.data.value)
const unrouted = computed(() => {
  if (!book.value || book.value.routes.length === 0) return []
  const placed = new Set(book.value.routes.flatMap((route) => route.stops))
  return book.value.locations.filter((location) => !placed.has(location.id))
})
const driverName = (id: string | null) => book.value?.drivers.find((person) => person.id === id)?.name ?? t('businessSettings.routes.noDriver')

const refused = (failure: unknown) =>
  isNotAllowed(failure) ? t('common.notAllowed') : failure instanceof RefusedError && failure.refusal === 'invalid' ? t('businessSettings.routes.nameTaken') : t('businessSettings.routes.notSaved')

function save(route: { id?: string; name: string; driverId: string | null }) {
  change.mutate(
    { kind: 'save', ...route },
    {
      onSuccess(id) {
        error.value = undefined
        form.value?.close()
        if (id) void router.push({ name: 'office-route', params: { routeId: id } })
      },
      onError: (failure) => (error.value = refused(failure)),
    },
  )
}

/** A kitchen on no route, being put at the end of one. */
const kitchen = ref<string>()
function place(routeId: string) {
  const route = book.value?.routes.find((item) => item.id === routeId)
  if (!route || !kitchen.value) return
  change.mutate({ kind: 'stops', id: routeId, locations: [...route.stops, kitchen.value] }, { onSuccess: () => placing.value?.close() })
}
</script>

<template>
  <div class="px-4 py-3.5">
    <AsyncRegion :region="region" :count="3" @retry="retry">
      <section v-if="unrouted.length > 0" class="mb-4 rounded-lg bg-waiting-tint px-4 py-3">
        <h3 class="font-semibold text-waiting">{{ t('businessSettings.routes.unroutedTitle') }}{{ t('order.summary.separator') }}{{ unrouted.length }}</h3>
        <p class="text-sm text-waiting">{{ t('businessSettings.routes.unroutedHint') }}</p>
        <ul v-list-keys class="mt-2 divide-y divide-waiting-edge">
          <li v-for="location in unrouted" :key="location.id">
            <button type="button" class="pressable flex min-h-12 w-full items-center gap-3 py-1.5 text-left active:bg-tap" @click="(kitchen = location.id), placing?.open()">
              <span class="min-w-0 flex-1">
                <span class="block font-semibold [overflow-wrap:anywhere]">{{ location.name }}</span>
                <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ location.clientName }}</span>
              </span>
              <span class="shrink-0 text-sm font-semibold text-waiting">{{ t('businessSettings.routes.addToRoute') }}</span>
            </button>
          </li>
        </ul>
      </section>

      <p v-if="book && book.routes.length === 0" class="mb-3 text-muted">{{ t('businessSettings.routes.empty') }}</p>
      <ul v-list-keys v-else class="divide-y divide-line rounded-lg border border-line">
        <li v-for="route in book?.routes" :key="route.id">
          <RouterLink :to="{ name: 'office-route', params: { routeId: route.id } }" class="pressable flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-well active:bg-tap">
            <span class="min-w-0 flex-1">
              <span class="block font-semibold [overflow-wrap:anywhere]">{{ route.name }}</span>
              <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ driverName(route.driverId) }}{{ t('order.summary.separator') }}{{ t('businessSettings.routes.stopsCount', { n: route.stops.length }, route.stops.length) }}</span>
            </span>
            <AppIcon name="chevron-right" :size="18" class="shrink-0 text-muted" />
          </RouterLink>
        </li>
      </ul>
    </AsyncRegion>
    <button type="button" class="raised pressable mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-key-edge bg-key font-semibold active:bg-tap" @click="(error = undefined), form?.open()">
      <AppIcon name="plus" :size="20" />{{ t('businessSettings.routes.add') }}
    </button>

    <RouteForm ref="form" :drivers="book?.drivers ?? []" :saving="change.isPending.value" :error="error" @save="save" />
    <SheetDialog ref="placing" :title="t('businessSettings.routes.whichRoute')">
      <ul class="space-y-2 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
        <li v-for="route in book?.routes" :key="route.id">
          <button type="button" class="raised pressable flex min-h-12 w-full items-center justify-between gap-3 rounded-lg border border-key-edge bg-key px-4 text-left font-semibold active:bg-tap disabled:opacity-60" :disabled="change.isPending.value" @click="place(route.id)">
            <span class="[overflow-wrap:anywhere]">{{ route.name }}</span>
            <span class="shrink-0 text-sm font-normal text-muted">{{ driverName(route.driverId) }}</span>
          </button>
        </li>
      </ul>
    </SheetDialog>
  </div>
</template>
