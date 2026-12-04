<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { coherent, type DateKind, dateKinds, type DayRange, dayRanges, type OrderSearch, rangesFor, type SearchSort, searchSorts, type SearchStatus, searchStatuses, statusesFor } from '@core/orderSearch'
import AppIcon from './AppIcon.vue'
import DateSheet from './DateSheet.vue'
import { useFormat } from './format'
import PillTrack from './PillTrack.vue'
import { pillActive, pillIdle, pillSegment } from './pillTrack'
import SheetDialog from './SheetDialog.vue'

/**
 * The filters of the office's order search, in the one sheet (from the bottom on a phone, a
 * dialog on a desk): delivery days, status, client and location, route, and the order. A draft
 * until "Show": the list does not move while the person is still choosing. Several choices side by
 * side are chips; a long list (clients, locations, routes) is a plain select.
 */
const props = defineProps<{
  /** Today where the business is: the calendar opens on it. */
  today: string
  /** Days and status only (a customer's own orders): no client, location, route or sort, and a sent order is "Sent". */
  simple?: boolean
  /** Asks for words too, at the top (where no search field of its own sits beside the list). */
  withWords?: boolean
  clients: readonly { id: string; name: string }[]
  locations: readonly { id: string; name: string; clientName: string }[]
  routes: readonly { id: string; name: string }[]
}>()
const emit = defineEmits<{ apply: [search: OrderSearch] }>()
const { t } = useI18n()
const format = useFormat()
const sheet = useTemplateRef('sheet')
const daySheet = useTemplateRef('daySheet')
/** Which end of the range the calendar is choosing. */
const choosing = ref<'from' | 'to'>('from')
function openDay(end: 'from' | 'to') {
  choosing.value = end
  daySheet.value?.open()
}
/** From never after To: a day on the wrong side moves the other end with it. */
function chooseDay(day: string) {
  const next: OrderSearch = { ...draft.value, [choosing.value]: day }
  if (next.from && next.to && next.from > next.to) next[choosing.value === 'from' ? 'to' : 'from'] = day
  draft.value = fit(next)
}
/** A search reaches back two years, and a year ahead. */
const shiftYears = (day: string, years: number) => `${Number(day.slice(0, 4)) + years}${day.slice(4)}`
const draft = ref<OrderSearch>({ statuses: [], sort: 'delivery', descending: true })

function open(search: OrderSearch) {
  draft.value = fit({ ...search, statuses: [...search.statuses] })
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

const rangeWords: Record<DayRange, () => string> = {
  today: () => t('find.ranges.today'),
  tomorrow: () => t('find.ranges.tomorrow'),
  thisWeek: () => t('find.ranges.thisWeek'),
  lastWeek: () => t('find.ranges.lastWeek'),
  thisMonth: () => t('find.ranges.thisMonth'),
  lastMonth: () => t('find.ranges.lastMonth'),
  custom: () => t('find.ranges.custom'),
}
const kindWords: Record<DateKind, () => string> = {
  delivery: () => t('find.dateKinds.delivery'),
  ordered: () => t('find.dateKinds.ordered'),
  invoiced: () => t('find.dateKinds.invoiced'),
}
/** No choice contradicts another: what stops fitting is taken off, and what cannot fit is shown off. */
const fit = (search: OrderSearch) => (props.today ? coherent(search, props.today) : search)
const ranges = computed(() => rangesFor(draft.value.dateOf))
const statusesFitting = computed(() => (props.today ? statusesFor(draft.value, props.today) : searchStatuses))

const kind = computed<DateKind>(() => draft.value.dateOf ?? 'delivery')
/** The pill slides when tapped; moved by a key, it jumps. */
const slides = ref(false)
function pickKind(next: DateKind, event: MouseEvent) {
  slides.value = event.detail > 0
  const search: OrderSearch = { ...draft.value }
  if (next === 'delivery') delete search.dateOf
  else search.dateOf = next
  draft.value = fit(search)
}
const statusWords: Record<SearchStatus, () => string> = {
  sent: () => (props.simple ? t('find.statuses.sentCustomer') : t('find.statuses.sent')),
  confirmed: () => t('find.statuses.confirmed'),
  delivered: () => t('find.statuses.delivered'),
  canceled: () => t('find.statuses.canceled'),
}
const sortWords: Record<SearchSort, () => string> = {
  delivery: () => t('find.sorts.delivery'),
  sent: () => t('find.sorts.sent'),
  reference: () => t('find.sorts.reference'),
  client: () => t('find.sorts.client'),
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
  draft.value = fit(next)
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
/**
 * Clears every filter and shows the orders at once, as the button says. Words typed here go too; the
 * office's words, typed in its search bar and not here, stay.
 */
function clear() {
  draft.value = { ...(!props.withWords && draft.value.words ? { words: draft.value.words } : {}), statuses: [], sort: 'delivery', descending: true }
  apply()
}
function apply() {
  const words = draft.value.words?.trim()
  const next: OrderSearch = { ...draft.value }
  if (!next.range) delete next.dateOf
  if (words) next.words = words
  else delete next.words
  draft.value = next
  emit('apply', draft.value)
  sheet.value?.close()
}

const chip = (on: boolean) => (on ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap')
const field = 'mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base'
</script>

<template>
  <SheetDialog ref="sheet" :title="t('find.filters')">
    <div class="space-y-5 px-4 pt-4" data-vaul-no-drag>
      <label v-if="withWords" class="block">
        <span class="quiet-label">{{ t('find.wordsLabel') }}</span>
        <input
          :value="draft.words ?? ''"
          type="search"
          enterkeyhint="search"
          autocomplete="off"
          maxlength="80"
          :class="field"
          @input="draft = { ...draft, words: ($event.target as HTMLInputElement).value }"
        />
      </label>
      <fieldset>
        <legend class="quiet-label mb-2">{{ t('find.dateOf') }}</legend>
        <!-- Which date is one setting, the app's sliding switch; the days below are chips, so the two never read as one row of choices. -->
        <PillTrack class="mb-4" :label="t('find.dateOf')" :count="dateKinds.length" :at="dateKinds.indexOf(kind)" :slides="slides">
          <button v-for="each in dateKinds" :key="each" type="button" :class="[pillSegment, kind === each ? pillActive : pillIdle]" :aria-pressed="kind === each" @click="pickKind(each, $event)">
            {{ kindWords[each]() }}
          </button>
        </PillTrack>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="range in dayRanges"
            :key="range"
            type="button"
            class="pressable min-h-11 rounded-lg px-3 font-normal hc:font-semibold disabled:opacity-40"
            :class="chip(draft.range === range)"
            :aria-pressed="draft.range === range"
            :disabled="!ranges.includes(range)"
            @click="pickRange(range)"
          >
            {{ rangeWords[range]() }}
          </button>
        </div>
        <!-- The app's own calendar, not the browser's date field: the same on every phone, never blank. -->
        <div v-if="draft.range === 'custom'" class="mt-3 divide-y divide-line overflow-hidden rounded-lg border border-edge">
          <button v-for="end in (['from', 'to'] as const)" :key="end" type="button" class="pressable flex min-h-12 w-full items-center justify-between gap-3 px-3 text-left active:bg-tap" @click="openDay(end)">
            <span class="quiet-label">{{ end === 'from' ? t('find.from') : t('find.to') }}</span>
            <span class="flex items-center gap-1 font-semibold">
              <span :class="draft[end] ? '' : 'text-muted'">{{ draft[end] ? format.day(draft[end]) : t('find.anyDay') }}</span>
              <AppIcon name="chevron-right" :size="18" class="text-muted" />
            </span>
          </button>
        </div>
      </fieldset>

      <fieldset>
        <legend class="quiet-label mb-2">{{ t('find.status') }}</legend>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="status in searchStatuses"
            :key="status"
            type="button"
            class="pressable min-h-11 rounded-lg px-3 font-normal hc:font-semibold disabled:opacity-40"
            :class="chip(draft.statuses.includes(status))"
            :aria-pressed="draft.statuses.includes(status)"
            :disabled="!statusesFitting.includes(status)"
            @click="flipStatus(status)"
          >
            {{ statusWords[status]() }}
          </button>
        </div>
      </fieldset>

      <div v-if="!simple" class="grid gap-4 sm:grid-cols-2">
        <label class="block">
          <span class="quiet-label">{{ t('find.client') }}</span>
          <select :value="draft.clientId ?? ''" :class="field" @change="setPick('clientId', ($event.target as HTMLSelectElement).value)">
            <option value="">{{ t('find.anyClient') }}</option>
            <option v-for="client in clients" :key="client.id" :value="client.id">{{ client.name }}</option>
          </select>
        </label>
        <label class="block">
          <span class="quiet-label">{{ t('find.location') }}</span>
          <select :value="draft.locationId ?? ''" :class="field" @change="setPick('locationId', ($event.target as HTMLSelectElement).value)">
            <option value="">{{ t('find.anyLocation') }}</option>
            <option v-for="place in places" :key="place.id" :value="place.id">{{ place.name }}{{ clientName ? '' : ` · ${place.clientName}` }}</option>
          </select>
        </label>
        <label v-if="routes.length > 0" class="block">
          <span class="quiet-label">{{ t('find.route') }}</span>
          <select :value="draft.routeId ?? ''" :class="field" @change="setPick('routeId', ($event.target as HTMLSelectElement).value)">
            <option value="">{{ t('find.anyRoute') }}</option>
            <option v-for="route in routes" :key="route.id" :value="route.id">{{ route.name }}</option>
          </select>
        </label>
        <label class="block">
          <span class="quiet-label">{{ t('find.sort') }}</span>
          <select v-model="draft.sort" :class="field">
            <option v-for="sort in searchSorts" :key="sort" :value="sort">{{ sortWords[sort]() }}</option>
          </select>
        </label>
      </div>
      <div v-if="!simple" class="flex gap-2">
        <button type="button" class="pressable min-h-11 rounded-lg px-3 font-normal hc:font-semibold" :class="chip(draft.descending)" :aria-pressed="draft.descending" @click="draft.descending = true">{{ t('find.newestFirst') }}</button>
        <button type="button" class="pressable min-h-11 rounded-lg px-3 font-normal hc:font-semibold" :class="chip(!draft.descending)" :aria-pressed="!draft.descending" @click="draft.descending = false">{{ t('find.oldestFirst') }}</button>
      </div>

      <!-- More filters, for the office: the screen that uses the sheet puts them here, in the same draft. -->
      <slot v-if="!simple" name="more" :search="draft" :change="(next: OrderSearch) => (draft = fit(next))" />

      <div class="sticky bottom-0 -mx-4 flex flex-col gap-2 border-t border-line bg-ground px-4 pt-3 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]">
        <button type="button" class="raised pressable min-h-12 rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press" @click="apply">{{ t('find.apply') }}</button>
        <button type="button" class="pressable min-h-11 rounded-lg font-semibold text-brand-text" @click="clear">{{ t('find.clear') }}</button>
      </div>
    </div>
  </SheetDialog>
  <DateSheet
    ref="daySheet"
    :title="choosing === 'from' ? t('find.from') : t('find.to')"
    :chosen="draft[choosing] ?? today"
    :today="today"
    :earliest="shiftYears(today, -2)"
    :latest="shiftYears(today, 1)"
    :allowed="() => true"
    @choose="chooseDay"
  />
</template>
