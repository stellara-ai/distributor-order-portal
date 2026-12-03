<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { type DayRange, dayRanges, type OrderSearch, type SearchSort, searchSorts, type SearchStatus, searchStatuses } from '@core/orderSearch'
import SheetDialog from '@/shared/SheetDialog.vue'

/**
 * The filters of the office's order search, in the one sheet (from the bottom on a phone, a
 * dialog on a desk): delivery days, status, client and location, route, and the order. A draft
 * until "Show": the list does not move while the person is still choosing. Several choices side by
 * side are chips; a long list (clients, locations, routes) is a plain select.
 */
const props = defineProps<{
  clients: readonly { id: string; name: string }[]
  locations: readonly { id: string; name: string; clientName: string }[]
  routes: readonly { id: string; name: string }[]
}>()
const emit = defineEmits<{ apply: [search: OrderSearch] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const draft = ref<OrderSearch>({ statuses: [], sort: 'delivery', descending: true })

function open(search: OrderSearch) {
  draft.value = { ...search, statuses: [...search.statuses] }
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

const rangeWords: Record<DayRange, () => string> = {
  today: () => t('office.find.ranges.today'),
  tomorrow: () => t('office.find.ranges.tomorrow'),
  thisWeek: () => t('office.find.ranges.thisWeek'),
  lastWeek: () => t('office.find.ranges.lastWeek'),
  thisMonth: () => t('office.find.ranges.thisMonth'),
  lastMonth: () => t('office.find.ranges.lastMonth'),
  custom: () => t('office.find.ranges.custom'),
}
const statusWords: Record<SearchStatus, () => string> = {
  sent: () => t('office.find.statuses.sent'),
  confirmed: () => t('office.find.statuses.confirmed'),
  delivered: () => t('office.find.statuses.delivered'),
  canceled: () => t('office.find.statuses.canceled'),
}
const sortWords: Record<SearchSort, () => string> = {
  delivery: () => t('office.find.sorts.delivery'),
  sent: () => t('office.find.sorts.sent'),
  reference: () => t('office.find.sorts.reference'),
  client: () => t('office.find.sorts.client'),
}

/** A chosen client narrows the locations to its own. */
const clientName = computed(() => props.clients.find((client) => client.id === draft.value.clientId)?.name)
const places = computed(() => (clientName.value ? props.locations.filter((place) => place.clientName === clientName.value) : props.locations))

function pickRange(range: DayRange) {
  const next: OrderSearch = { ...draft.value }
  delete next.from
  delete next.to
  if (draft.value.range === range) delete next.range
  else next.range = range
  draft.value = next
}
function flipStatus(status: SearchStatus) {
  const now = draft.value.statuses
  draft.value = { ...draft.value, statuses: now.includes(status) ? now.filter((item) => item !== status) : searchStatuses.filter((item) => item === status || now.includes(item)) }
}
function setPick(key: 'clientId' | 'locationId' | 'routeId', value: string) {
  const next: OrderSearch = { ...draft.value }
  if (value) next[key] = value
  else delete next[key]
  // Another client's location no longer applies.
  if (key === 'clientId') delete next.locationId
  draft.value = next
}
function clear() {
  draft.value = { ...(draft.value.words ? { words: draft.value.words } : {}), statuses: [], sort: 'delivery', descending: true }
}
function apply() {
  emit('apply', draft.value)
  sheet.value?.close()
}

const chip = (on: boolean) => (on ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap')
const field = 'mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base'
</script>

<template>
  <SheetDialog ref="sheet" :title="t('office.find.filters')">
    <div class="space-y-5 px-4 pt-4" data-vaul-no-drag>
      <fieldset>
        <legend class="quiet-label mb-2">{{ t('office.find.delivery') }}</legend>
        <div class="flex flex-wrap gap-2">
          <button v-for="range in dayRanges" :key="range" type="button" class="pressable min-h-11 rounded-lg px-3 font-semibold" :class="chip(draft.range === range)" :aria-pressed="draft.range === range" @click="pickRange(range)">
            {{ rangeWords[range]() }}
          </button>
        </div>
        <!-- A phone's date field has a width of its own: each takes half and never more. -->
        <div v-if="draft.range === 'custom'" class="mt-3 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
          <label class="block min-w-0"><span class="quiet-label">{{ t('office.find.from') }}</span><input v-model="draft.from" type="date" :class="[field, 'min-w-0 appearance-none']" /></label>
          <label class="block min-w-0"><span class="quiet-label">{{ t('office.find.to') }}</span><input v-model="draft.to" type="date" :class="[field, 'min-w-0 appearance-none']" /></label>
        </div>
      </fieldset>

      <fieldset>
        <legend class="quiet-label mb-2">{{ t('office.find.status') }}</legend>
        <div class="flex flex-wrap gap-2">
          <button v-for="status in searchStatuses" :key="status" type="button" class="pressable min-h-11 rounded-lg px-3 font-semibold" :class="chip(draft.statuses.includes(status))" :aria-pressed="draft.statuses.includes(status)" @click="flipStatus(status)">
            {{ statusWords[status]() }}
          </button>
        </div>
      </fieldset>

      <div class="grid gap-4 sm:grid-cols-2">
        <label class="block">
          <span class="quiet-label">{{ t('office.find.client') }}</span>
          <select :value="draft.clientId ?? ''" :class="field" @change="setPick('clientId', ($event.target as HTMLSelectElement).value)">
            <option value="">{{ t('office.find.anyClient') }}</option>
            <option v-for="client in clients" :key="client.id" :value="client.id">{{ client.name }}</option>
          </select>
        </label>
        <label class="block">
          <span class="quiet-label">{{ t('office.find.location') }}</span>
          <select :value="draft.locationId ?? ''" :class="field" @change="setPick('locationId', ($event.target as HTMLSelectElement).value)">
            <option value="">{{ t('office.find.anyLocation') }}</option>
            <option v-for="place in places" :key="place.id" :value="place.id">{{ place.name }}{{ clientName ? '' : ` · ${place.clientName}` }}</option>
          </select>
        </label>
        <label v-if="routes.length > 0" class="block">
          <span class="quiet-label">{{ t('office.find.route') }}</span>
          <select :value="draft.routeId ?? ''" :class="field" @change="setPick('routeId', ($event.target as HTMLSelectElement).value)">
            <option value="">{{ t('office.find.anyRoute') }}</option>
            <option v-for="route in routes" :key="route.id" :value="route.id">{{ route.name }}</option>
          </select>
        </label>
        <label class="block">
          <span class="quiet-label">{{ t('office.find.sort') }}</span>
          <select v-model="draft.sort" :class="field">
            <option v-for="sort in searchSorts" :key="sort" :value="sort">{{ sortWords[sort]() }}</option>
          </select>
        </label>
      </div>
      <div class="flex gap-2">
        <button type="button" class="pressable min-h-11 rounded-lg px-3 font-semibold" :class="chip(draft.descending)" :aria-pressed="draft.descending" @click="draft.descending = true">{{ t('office.find.newestFirst') }}</button>
        <button type="button" class="pressable min-h-11 rounded-lg px-3 font-semibold" :class="chip(!draft.descending)" :aria-pressed="!draft.descending" @click="draft.descending = false">{{ t('office.find.oldestFirst') }}</button>
      </div>

      <div class="sticky bottom-0 -mx-4 flex flex-col gap-2 border-t border-line bg-ground px-4 pt-3 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]">
        <button type="button" class="raised pressable min-h-12 rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press" @click="apply">{{ t('office.find.apply') }}</button>
        <button type="button" class="pressable min-h-11 rounded-lg font-semibold text-brand-text" @click="clear">{{ t('office.find.clear') }}</button>
      </div>
    </div>
  </SheetDialog>
</template>
