<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import AppIcon from '@/shared/AppIcon.vue'
import SearchField from '@/shared/SearchField.vue'
import FavoritesRail, { type SavedKind } from '../components/FavoritesRail.vue'
import ListStatus from '../components/ListStatus.vue'
import ViewSwitch from '../components/ViewSwitch.vue'
import FavoritesArea from './FavoritesArea.vue'
import OrderLayout from './OrderLayout.vue'
import { useFavorites } from './useFavorites'
import { useListFilter } from './useListFilter'
import { useOrder } from './useOrder'
import { useReload } from './useReload'
import { useDesk } from '@/shared/useDesk'
import { landedHere } from './pageLanding'

/**
 * The Favorites tab (owner, 2026-12-11), in the same frame as Products so nothing moves between
 * them: the tabs and the search in the same row, the favorites down the side where Products has its
 * categories, and the cards where its products are. The search finds a favorite by its name or a
 * product in it. A business that turned favorites off has no tab, so the address leads to Products.
 */
const { t } = useI18n()
const router = useRouter()
const order = useOrder()
const favorites = useFavorites(order)
const retry = useReload()
const { query, category } = useListFilter()
const desk = useDesk()
/** The kind of saved order shown, kept in the address as a list's category is; any other value shows them all. */
const kinds: readonly string[] = ['auto', 'scheduled', 'favorites']
const kind = computed<SavedKind | undefined>(() => (category.value && kinds.includes(category.value) ? (category.value as SavedKind) : undefined))

/** Until the location's favorites have come once: the location may still be choosing, so nothing says "none" too early. */
const loading = computed(() => favorites.query.data.value === undefined && !favorites.query.isError.value)
const failed = computed(() => favorites.query.isError.value && favorites.favorites.value.length === 0)
const none = computed(() => !loading.value && !failed.value && favorites.favorites.value.length === 0)

/** One kind each, so none is counted twice: it sends on its own, it is scheduled, or it is only kept. */
function kindOf(favorite: (typeof favorites.favorites.value)[number]): SavedKind {
  if (favorite.days.length === 0 || !order.features.value.schedules) return 'favorites'
  return favorites.sendsItself(favorite) ? 'auto' : 'scheduled'
}
const readyIds = computed(() => new Set(favorites.ready.value.map((favorite) => favorite.id)))
/** The side menu: each favorite, those ready first, as their cards are ordered. */
const railItems = computed(() =>
  [...favorites.favorites.value]
    .sort((a, b) => Number(readyIds.value.has(b.id)) - Number(readyIds.value.has(a.id)))
    .map((favorite) => ({
      id: favorite.id,
      name: favorite.name,
      ready: readyIds.value.has(favorite.id),
      kind: kindOf(favorite),
    })),
)

/**
 * The favorite picked beside: its card scrolled into view and shown chosen; All goes back to the top with nothing chosen, in the menu or the cards (owner, 2026-12-12), kept as "".
 * Opened by a refresh (or the app opened anew), the screen starts on All (owner, 2026-12-12), whatever order is in hand.
 */
const landed = landedHere()
const chosen = ref<string | undefined>(landed ? '' : undefined)
async function choose(id: string | undefined) {
  chosen.value = id ?? ''
  query.value = ''
  await nextTick()
  const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
  // Only as far as it takes to show it, so up and down in the menu move the page no more than needed.
  if (id) document.getElementById(`favorite-${id}`)?.scrollIntoView({ behavior, block: 'nearest' })
  else window.scrollTo({ top: 0, behavior })
}
/** A card used on a desk: chosen in the menu too, the search kept. */
const picked = (id: string) => (chosen.value = id)

/**
 * After a refresh, an order still exactly as a favorite filled it is let go, so the panel says no order is chosen;
 * one the customer changed (quantities, a request, a note) is kept, as their work (owner, 2026-12-12).
 */
if (landed) {
  const stop = watch(
    () => [favorites.query.data.value, order.draft.value] as const,
    ([kept, draft]) => {
      if (kept === undefined || !draft) return
      stop()
      const favorite = favorites.favorites.value.find((one) => one.id === draft.favorite)
      if (!favorite || draft.change || draft.sending || draft.requests.length > 0 || draft.note.trim() !== '') return
      const given = Object.entries(draft.quantities).filter(([, quantity]) => quantity > 0)
      const wanted = Object.entries(favorites.quantitiesOf(favorite))
      const same = given.length === wanted.length && wanted.every(([id, quantity]) => draft.quantities[id] === quantity)
      if (same) order.clear()
    },
    { immediate: true },
  )
}

watch(
  () => order.session.data.value,
  (session) => {
    if (session && !session.features.favorites) router.replace({ name: 'order-usual' })
  },
  { immediate: true },
)
</script>

<template>
  <OrderLayout
    :title="t('favorites.heading')"
    title-hidden
    :action-label="t('order.review')"
    :action-disabled="order.isEmpty.value"
    @action="router.push({ name: 'order-review' })"
  >
    <div class="px-4 py-3 max-sm:py-2 desk:px-0 desk:pt-0">
      <div class="flex flex-col gap-3 md:flex-row md:items-center">
        <ViewSwitch current="favorites" :ready="favorites.ready.value.length" class="min-w-0 md:shrink-0" />
        <SearchField v-model="query" class="min-w-0 md:flex-1" :compact="desk" :label="t('favorites.searchLabel')" :placeholder="desk ? t('favorites.desk.search') : t('favorites.search')" />
      </div>
    </div>
    <template v-if="railItems.length > 0" #rail>
      <FavoritesRail :favorites="railItems" :chosen="chosen" :kind="kind" @choose="choose" @kind="category = $event" />
    </template>
    <ListStatus v-if="loading || failed" :failed="failed" @retry="retry" />
    <template v-else>
      <FavoritesArea :query="query" :kind="kind" :chosen="chosen" @choose="picked" />
      <!-- None yet: in the middle of the list's place, as the empty order panel beside it (owner, 2026-12-12). -->
      <div v-if="none" class="flex flex-col items-center px-6 py-16 text-center">
        <span class="grid size-12 place-items-center rounded-full bg-well text-muted" aria-hidden="true"><AppIcon name="bookmark" :size="22" /></span>
        <p class="mt-3 max-w-sm text-muted">{{ t('favorites.none') }}</p>
      </div>
    </template>
  </OrderLayout>
</template>
