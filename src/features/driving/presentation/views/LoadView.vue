<script setup lang="ts">
import { computed, onScopeDispose, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { loadProgress, pickByProduct, pickByStop } from '@core/pickList'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import { pillActive, pillIdle, pillSegment } from '@/shared/pillTrack'
import PillTrack from '@/shared/PillTrack.vue'
import { isNotAllowed } from '@/shared/notAllowed'
import { useLinePhotos, useOrdersQuery, useSetLoaded, useStopOrderQuery } from '../../data/queries'
import type { PickProduct, PickView } from '../../model'
import LoadedNotice from '../components/LoadedNotice.vue'
import PickRow from '../components/PickRow.vue'
import DriveFrame from './DriveFrame.vue'
import { useDriveDay } from './useDriveDay'
import { useSettling } from './useSettling'

/**
 * What to put on the truck for the day. By product (the default): one row per product with
 * its total over every stop, in the order the catalog lists them, what is still to load first.
 * By stop: the last stop first, as a truck is loaded. Tap a row when it is on the truck: it is
 * marked where it is, moves down among what is loaded a second later (never under a tap in
 * progress), and Undo puts it back for a few seconds.
 */
const { t, locale } = useI18n()
const format = useFormat()
const route = useRoute()
const router = useRouter()
const { days, day } = useDriveDay()
const orders = useOrdersQuery(day)
/** Each product's photo beside it, unless the business turned them off. */
const photos = useLinePhotos()
const photoOf = (productId: string | undefined) => (photos.value === undefined ? undefined : productId ? (photos.value[productId] ?? '') : '')
const loading = useSetLoaded(day)

const lang = computed(() => locale.value as AppLocale)
const view = computed<PickView>(() => (route.query.view === 'stop' ? 'stop' : 'product'))
function show(next: PickView) {
  const rest = { ...route.query }
  delete rest.view
  void router.replace({ query: next === 'product' ? rest : { ...rest, view: next } })
}

const groups = computed(() => pickByProduct(orders.data.value ?? [], lang.value))
const progress = computed(() => loadProgress(groups.value))
const { held, hold } = useSettling()
/** Done, and no longer held where it was ticked. */
const settled = (key: string, isLoaded: boolean) => isLoaded && !held.value.has(key)
const toLoad = computed(() =>
  groups.value.map((group) => ({ ...group, products: group.products.filter((product) => !settled(product.key, product.loaded)) })).filter((group) => group.products.length > 0),
)
const loaded = computed(() => groups.value.flatMap((group) => group.products.filter((product) => settled(product.key, product.loaded))))
const chosen = useStopOrderQuery(day)
/** Each stop's rows, what is still to load first, done rows sinking below once settled. */
const byStop = computed(() =>
  pickByStop(orders.data.value ?? [], chosen.data.value ?? []).map((block) => ({
    ...block,
    items: [...block.items].sort((a, b) => Number(settled(`${block.stop.key}|${a.key}`, a.loaded)) - Number(settled(`${block.stop.key}|${b.key}`, b.loaded))),
  })),
)

/** The widest number in the view, so the numbers line up and a list of single digits sits close to its ticks. */
const digits = computed(() => {
  const totals = view.value === 'stop' ? byStop.value.flatMap((block) => block.items.map((item) => item.total)) : groups.value.flatMap((group) => group.products.map((product) => product.total))
  return Math.max(1, ...totals.map((total) => format.quantity(total).length))
})

function groupName(key: string, name: { en: string; es: string } | undefined): string {
  if (key === 'requests') return t('drive.load.specials')
  return name ? name[lang.value] : t('drive.load.other')
}

function split(product: PickProduct): string | undefined {
  if (product.split.length < 2) return product.split[0] ? product.split[0].locationName : undefined
  return product.split.map((part) => `${format.quantity(part.quantity)} ${part.locationName}`).join(' · ')
}

/** Everything at once: on the truck, or all ticks off again. */
const allLoaded = computed(() => progress.value.total > 0 && progress.value.loaded === progress.value.total)
function toggleAll() {
  loading.mutate({ items: groups.value.flatMap((group) => group.products.flatMap((product) => product.lineIds)), loaded: !allLoaded.value })
}

/** The last tick, while Undo can take it back. */
const lastLoaded = ref<{ name: string; lineIds: string[] }>()
let undoTimer: ReturnType<typeof setTimeout> | undefined
onScopeDispose(() => clearTimeout(undoTimer))

function toggle(key: string, name: string, lines: string[], isLoaded: boolean) {
  loading.mutate({ items: lines, loaded: !isLoaded })
  hold(key)
  clearTimeout(undoTimer)
  lastLoaded.value = isLoaded ? undefined : { name, lineIds: lines }
  if (!isLoaded) undoTimer = setTimeout(() => (lastLoaded.value = undefined), 5000)
}

function undo() {
  if (!lastLoaded.value) return
  loading.mutate({ items: lastLoaded.value.lineIds, loaded: false })
  lastLoaded.value = undefined
  clearTimeout(undoTimer)
}
</script>

<template>
  <DriveFrame :title="t('drive.load.title')">
    <PillTrack :label="t('drive.load.view')" :second="view === 'stop'">
      <button type="button" :class="[pillSegment, view === 'product' ? pillActive : pillIdle]" :aria-pressed="view === 'product'" @click="show('product')">
        {{ t('drive.load.byProduct') }}
      </button>
      <button type="button" :class="[pillSegment, view === 'stop' ? pillActive : pillIdle]" :aria-pressed="view === 'stop'" @click="show('stop')">
        {{ t('drive.load.byStop') }}
      </button>
    </PillTrack>

    <p v-if="loading.isError.value" class="mt-4 flex items-center gap-2 rounded-lg bg-problem-tint px-4 py-3 font-semibold text-problem" role="alert">
      <AppIcon name="alert" :size="22" />{{ isNotAllowed(loading.error.value) ? t('common.notAllowed') : t('drive.load.notSaved') }}
    </p>

    <p v-if="orders.isPending.value || days.isPending.value" class="mt-8 text-center text-muted" role="status">{{ t('drive.loading') }}</p>
    <div v-else-if="orders.isError.value || days.isError.value" class="mt-8 text-center" role="alert">
      <p class="font-semibold">{{ t('drive.loadFailed') }}</p>
      <button type="button" class="raised pressable mt-3 min-h-12 rounded-lg border border-key-edge bg-key px-6 font-semibold active:bg-tap" @click="orders.refetch()">
        {{ t('drive.retry') }}
      </button>
    </div>
    <p v-else-if="progress.total === 0" class="mt-10 text-center text-lg text-muted">{{ t('drive.load.nothing') }}</p>

    <template v-else>
      <div class="mt-5" role="status">
        <p class="text-lg font-semibold">
          {{ progress.loaded === progress.total ? t('drive.load.allLoaded') : t('drive.load.progress', { loaded: progress.loaded, total: progress.total }) }}
        </p>
        <div class="mt-2 h-2.5 overflow-hidden rounded-full bg-well" aria-hidden="true">
          <div class="h-full rounded-full bg-brand transition-[width] duration-300" :style="{ width: `${(progress.loaded / progress.total) * 100}%` }" />
        </div>
      </div>
      <AsyncButton
        class="raised pressable mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-key-edge bg-key font-semibold active:bg-tap disabled:opacity-60"
        :busy="loading.isPending.value"
        @click="toggleAll"
      >
        <AppIcon :name="allLoaded ? 'close' : 'check'" :size="20" />{{ allLoaded ? t('drive.load.unloadAll') : t('drive.load.loadAll') }}
      </AsyncButton>

      <template v-if="view === 'product'">
        <section v-for="group in toLoad" :key="group.key" class="mt-6">
          <h2 class="quiet-label px-1">{{ groupName(group.key, group.name) }}</h2>
          <TransitionGroup name="ui-list" tag="ul" class="relative mt-2 divide-y divide-line overflow-hidden rounded-lg border border-line bg-chosen">
            <li v-for="product in group.products" :key="product.key" class="bg-chosen">
              <PickRow
                :digits="digits"
                :quantity="format.quantity(product.total)"
                :name="product.name[lang]"
                :unit="product.unit?.[lang]"
                :split="split(product)"
                :loaded="product.loaded"
                :changed="product.changed"
                :special="group.key === 'requests'"
                :photo="photoOf(product.productId)"
                @toggle="toggle(product.key, product.name[lang], product.lineIds, product.loaded)"
              />
            </li>
          </TransitionGroup>
        </section>
        <section v-if="loaded.length > 0" class="mt-8">
          <h2 class="quiet-label px-1">{{ t('drive.load.onTruck', loaded.length) }}</h2>
          <TransitionGroup name="ui-list" tag="ul" class="relative mt-2 divide-y divide-line overflow-hidden rounded-lg border border-line bg-chosen">
            <li v-for="product in loaded" :key="product.key" class="bg-chosen">
              <PickRow
                :digits="digits"
                :quantity="format.quantity(product.total)"
                :name="product.name[lang]"
                :unit="product.unit?.[lang]"
                :loaded="true"
                :changed="false"
                :special="product.key.startsWith('request:')"
                :photo="photoOf(product.productId)"
                @toggle="toggle(product.key, product.name[lang], product.lineIds, true)"
              />
            </li>
          </TransitionGroup>
        </section>
      </template>

      <template v-else>
        <section v-for="{ stop, number, items } in byStop" :key="stop.key" class="mt-6">
          <h2 class="flex items-baseline gap-2 px-1">
            <span class="tabular text-lg font-bold text-brand-text">{{ t('drive.stops.number', { number }) }}</span>
            <span class="min-w-0 text-lg font-bold [overflow-wrap:anywhere]">{{ stop.location.name }}</span>
          </h2>
          <TransitionGroup name="ui-list" tag="ul" class="relative mt-2 divide-y divide-line overflow-hidden rounded-lg border border-line bg-chosen">
            <li v-for="item in items" :key="item.key" class="bg-chosen">
              <PickRow
                :digits="digits"
                :quantity="format.quantity(item.total)"
                :name="item.name[lang]"
                :unit="item.unit?.[lang]"
                :loaded="item.loaded"
                :changed="item.changed"
                :special="item.productId === undefined"
                :photo="photoOf(item.productId)"
                @toggle="toggle(`${stop.key}|${item.key}`, item.name[lang], item.lineIds, item.loaded)"
              />
            </li>
          </TransitionGroup>
        </section>
      </template>
    </template>

    <LoadedNotice :name="lastLoaded?.name" @undo="undo" />
  </DriveFrame>
</template>
