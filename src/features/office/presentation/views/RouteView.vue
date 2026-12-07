<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { RefusedError } from '@core/orderInput'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useRegion } from '@/shared/region'
import ReorderList from '@/shared/ReorderList.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import { isNotAllowed } from '@/shared/notAllowed'
import { useRouteChange, useRoutesQuery } from '../../data/queries'
import type { RouteChange } from '../../model/routes'
import DayChangeSheet from '../components/routes/DayChangeSheet.vue'
import DayChanges from '../components/routes/DayChanges.vue'
import LocationPicker from '../components/LocationPicker.vue'
import RouteForm from '../components/routes/RouteForm.vue'
import OfficeLayout from './OfficeLayout.vue'

/**
 * One route: its driver, its kitchens in their usual order (dragged or moved with the arrows, a
 * kitchen pressed to move it for a day or take it off), kitchens added from any route or none, and
 * the changes for one day: another driver, or a kitchen on another route.
 */
const props = defineProps<{ routeId: string }>()
const { t, locale } = useI18n()
const router = useRouter()
const routes = useRoutesQuery()
const { region, retry } = useRegion(routes)
const change = useRouteChange()
const form = useTemplateRef('form')
const picker = useTemplateRef('picker')
const stopSheet = useTemplateRef('stopSheet')
const dayDriver = useTemplateRef('dayDriver')
const dayStop = useTemplateRef('dayStop')
const error = ref<string>()

const book = computed(() => routes.data.value)
const route = computed(() => book.value?.routes.find((item) => item.id === props.routeId))
const kitchen = (id: string) => book.value?.locations.find((location) => location.id === id)
const routeName = (id: string) => book.value?.routes.find((item) => item.id === id)?.name ?? ''
const personName = (id: string | null) => book.value?.drivers.find((person) => person.id === id)?.name ?? t('businessSettings.routes.noDriver')
const sayDay = (day: string) => new Intl.DateTimeFormat(locale.value, { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`))

const stops = computed(() => (route.value?.stops ?? []).map((id) => ({ id, name: kitchen(id)?.name ?? '', detail: kitchen(id)?.clientName ?? '' })))
const others = computed(() =>
  (book.value?.locations ?? [])
    .filter((location) => !route.value?.stops.includes(location.id))
    .map((location) => {
      const on = book.value?.routes.find((item) => item.stops.includes(location.id))
      return { ...location, note: on ? t('businessSettings.routes.onRoute', { route: on.name }) : t('businessSettings.routes.unroutedTitle'), flagged: !on }
    }),
)
const changes = computed(() => [
  ...(book.value?.dayDrivers ?? []).filter((row) => row.routeId === props.routeId).map((row) => ({ key: `driver:${row.day}`, day: sayDay(row.day), said: t('businessSettings.routes.drives', { driver: personName(row.driverId) }) })),
  ...(book.value?.dayStops ?? [])
    .filter((row) => row.routeId === props.routeId || route.value?.stops.includes(row.locationId))
    .map((row) => ({
      key: `stop:${row.locationId}:${row.day}`,
      day: sayDay(row.day),
      said: row.routeId === props.routeId ? t('businessSettings.routes.movedIn', { location: kitchen(row.locationId)?.name ?? '' }) : t('businessSettings.routes.movedOut', { location: kitchen(row.locationId)?.name ?? '', route: routeName(row.routeId) }),
    })),
])

function run(routeChange: RouteChange, done?: () => void) {
  change.mutate(routeChange, {
    onSuccess() {
      error.value = undefined
      done?.()
    },
    onError: (failure) => (error.value = isNotAllowed(failure) ? t('common.notAllowed') : failure instanceof RefusedError && failure.refusal === 'invalid' ? t('businessSettings.routes.nameTaken') : t('businessSettings.routes.notSaved')),
  })
}
const setStops = (locations: string[], done?: () => void) => run({ kind: 'stops', id: props.routeId, locations }, done)

/** The kitchen pressed in the list. */
const chosen = ref<string>()
function undo(key: string) {
  const [kind, first, day] = key.split(':')
  if (kind === 'driver' && first) run({ kind: 'dayDriver', routeId: props.routeId, day: first, driverId: null })
  if (kind === 'stop' && first && day) run({ kind: 'dayStop', locationId: first, day, routeId: null })
}
const otherRoutes = computed(() => (book.value?.routes ?? []).filter((item) => item.id !== props.routeId).map((item) => ({ value: item.id, label: item.name })))
</script>

<template>
  <OfficeLayout :title="route?.name ?? t('businessSettings.routes.back')" :back="{ name: 'office-settings-section', params: { section: 'routes' } }">
    <div class="mx-auto w-full max-w-[44rem] px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] desk:px-6 desk:pt-6">
      <AsyncRegion :region="region" shape="form" @retry="retry">
        <p v-if="!route" class="py-10 text-center text-muted">{{ t('businessSettings.routes.notFound') }}</p>
        <template v-else>
          <!-- The route's name and driver, pressed as a whole to rename it, change its driver or delete it. -->
          <button type="button" class="ui-card pressable flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left active:bg-tap" @click="(error = undefined), form?.open(route)">
            <span class="min-w-0 flex-1">
              <span class="block text-xl font-bold [overflow-wrap:anywhere]">{{ route.name }}</span>
              <span class="block text-muted [overflow-wrap:anywhere]">{{ t('businessSettings.routes.driver') }}{{ t('order.summary.separator') }}{{ personName(route.driverId) }}</span>
            </span>
            <span class="flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-key-edge bg-key px-3 font-semibold">
              <AppIcon name="edit" :size="18" />{{ t('businessSettings.routes.edit') }}
            </span>
          </button>
          <p class="mt-1.5 px-1 text-sm text-muted">{{ t('businessSettings.routes.editHint') }}</p>

          <h2 class="quiet-label mt-6 mb-2">{{ t('businessSettings.routes.stops') }}</h2>
          <ReorderList v-if="stops.length > 0" :items="stops" choosable @reorder="setStops" @choose="(chosen = $event), stopSheet?.open()" />
          <p v-else class="text-muted">{{ t('businessSettings.routes.noStops') }}</p>
          <button type="button" class="raised pressable mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-key-edge bg-key font-semibold active:bg-tap" @click="picker?.open()">
            <AppIcon name="plus" :size="20" />{{ t('businessSettings.routes.addStop') }}
          </button>

          <h2 class="quiet-label mt-6 mb-2">{{ t('businessSettings.routes.forADay') }}</h2>
          <DayChanges :changes="changes" :busy="change.isPending.value" @undo="undo" />
          <button type="button" class="raised pressable mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-key-edge bg-key font-semibold active:bg-tap" @click="(error = undefined), dayDriver?.open()">
            {{ t('businessSettings.routes.otherDriver') }}
          </button>
          <p v-if="error" class="mt-2 text-sm font-semibold text-problem" role="alert">{{ error }}</p>
        </template>
      </AsyncRegion>
    </div>

    <RouteForm ref="form" :drivers="book?.drivers ?? []" :saving="change.isPending.value" :error="error"
      @save="run({ kind: 'save', ...$event }, () => form?.close())"
      @remove="run({ kind: 'remove', id: $event }, () => router.replace({ name: 'office-settings-section', params: { section: 'routes' } }))" />
    <LocationPicker ref="picker" :title="t('businessSettings.routes.pickKitchen')" :none="t('businessSettings.routes.allOnRoute')" :locations="others" @pick="setStops([...(route?.stops ?? []), $event], () => picker?.close())" />
    <SheetDialog ref="stopSheet" :title="(chosen && kitchen(chosen)?.name) || ''">
      <div class="space-y-2 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
        <button v-if="otherRoutes.length > 0" type="button" class="raised pressable min-h-12 w-full rounded-lg border border-key-edge bg-key font-semibold active:bg-tap" @click="stopSheet?.close(), dayStop?.open()">
          {{ t('businessSettings.routes.moveStop') }}
        </button>
        <button type="button" class="pressable min-h-12 w-full rounded-lg font-semibold text-problem active:bg-problem-tint" :disabled="change.isPending.value" @click="setStops((route?.stops ?? []).filter((id) => id !== chosen), () => stopSheet?.close())">
          {{ t('businessSettings.routes.removeStop') }}
        </button>
      </div>
    </SheetDialog>
    <DayChangeSheet ref="dayDriver" :title="t('businessSettings.routes.otherDriver')" :choice-label="t('businessSettings.routes.driver')" :options="(book?.drivers ?? []).map((person) => ({ value: person.id, label: person.name }))" :saving="change.isPending.value" :error="error"
      @save="run({ kind: 'dayDriver', routeId: routeId, day: $event.day, driverId: $event.value }, () => dayDriver?.close())" />
    <DayChangeSheet ref="dayStop" :title="t('businessSettings.routes.moveStop')" :choice-label="t('businessSettings.routes.toRoute')" :options="otherRoutes" :saving="change.isPending.value" :error="error"
      @save="chosen && run({ kind: 'dayStop', locationId: chosen, day: $event.day, routeId: $event.value }, () => dayStop?.close())" />
  </OfficeLayout>
</template>
