<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import type { TicketShown } from './FavoriteTickets.vue'

/**
 * One favorite as a picture card (owner, 2026-12-12): a ••• above its picture opens its details (use,
 * name and days, remove); its name at the top left in the main color's ink, who kept it under it; its products' photos, rounded, up to six (flat grey ghost tiles where it has none), the last saying how many more,
 * with "ready", "⚡ Auto" (sends on its own) or "Scheduled" over them, then its total and how many products; and, each a one-line label over
 * its fact, its last order, and with a schedule its next with the time under it and its days (without one, last order alone). Tapping the picture or the name uses it, as
 * the menu beside does. Chosen, only its edge takes a soft tone of the main color: no fill, no halo. Its look is its own (`ui-favorite-card`, from `brand.favoriteCard`), not the other cards'.
 */
/** `viewOnly`: someone who may only look (view only, or the office seeing as a customer) sees it, locked, with no •••. */
const props = defineProps<TicketShown & { locked: boolean; chosen?: boolean; desk?: boolean; viewOnly?: boolean }>()
const emit = defineEmits<{ review: []; edit: [] }>()

const { t } = useI18n()

/** A photo that fails to load leaves its tile, tinted. */
const failed = ref(new Set<string>())
/** Products beyond the tiles, said over the last one. */
const more = computed(() => props.count - props.photos.length)
/** How many tiles: one per photo, or with none, ghost tiles, one per product up to six. */
const tiles = computed(() => props.photos.length || Math.min(Math.max(props.count, 1), 6))
/** Tiles laid out by how many: one wide, side by side, or one tall beside the rest. */
const layout = computed(() => {
  const n = tiles.value
  return { gridTemplateColumns: `repeat(${n <= 4 ? Math.min(n, 2) : 3}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${n <= 2 ? 1 : 2}, minmax(0, 1fr))` }
})
const tall = computed(() => tiles.value === 3 || tiles.value === 5)
const cannotUse = computed(() => props.locked || props.viewOnly || props.count === 0)
const useLabel = computed(() => (props.ready && !props.desk ? t('favorites.checkAndSend') : t('favorites.card.use', { name: props.name })))
</script>

<template>
  <article class="ui-picture-card ui-favorite-card ui-zoom-host flex h-full flex-col px-4 pt-3 pb-5" :class="chosen ? 'ui-chosen-ring' : ''">
    <!-- Its name at the top left, in the main color's ink, who kept it under it, and its ••• at the right (owner, 2026-12-12). -->
    <div class="mb-3 flex items-start gap-2">
      <div class="min-h-14 min-w-0 flex-1 pt-1.5">
        <button type="button" class="pressable -mx-1 block max-w-full rounded-md px-1 text-left disabled:cursor-default" :disabled="cannotUse" tabindex="-1" @click="emit('review')">
          <h3 class="text-xl leading-snug font-semibold tracking-tight text-brand-text [overflow-wrap:anywhere]">{{ name }}</h3>
        </button>
        <p v-if="madeBy" class="truncate text-sm text-muted">{{ t('favorites.card.madeBy', { name: madeBy }) }}</p>
      </div>
      <button
        v-if="!viewOnly"
        type="button"
        class="pressable pressable-inside -mr-2 flex size-11 shrink-0 items-center justify-center gap-1 rounded-full"
        :aria-label="t('favorites.card.details', { name })"
        :title="t('favorites.card.details', { name })"
        @click="emit('edit')"
      >
        <span v-for="dot in 3" :key="dot" class="ui-more-dot size-[7px] rounded-full" aria-hidden="true" />
      </button>
    </div>

    <button type="button" class="ui-shine pressable relative block w-full overflow-hidden rounded-2xl text-left disabled:cursor-default" :aria-label="useLabel" :disabled="cannotUse" @click="emit('review')">
      <div v-if="photos.length > 0" class="ui-zoom grid aspect-[5/4] gap-1" :style="layout" aria-hidden="true">
        <div v-for="(photo, index) in photos" :key="photo" class="relative bg-well" :class="index === 0 && tall ? 'row-span-2' : ''">
          <img v-if="!failed.has(photo)" :src="photo" alt="" loading="lazy" decoding="async" class="size-full object-cover" @error="failed = new Set(failed).add(photo)" />
          <span v-if="index === photos.length - 1 && more > 0" class="ui-photo-veil absolute inset-0 grid place-items-center text-2xl font-bold">
            {{ t('favorites.card.more', { n: more }) }}
          </span>
        </div>
      </div>
      <!-- No photos: ghost tiles, flat grey, laid out as photos would be (owner, 2026-12-12). -->
      <div v-else class="ui-zoom grid aspect-[5/4] gap-1" :style="layout" aria-hidden="true">
        <div v-for="tile in tiles" :key="tile" class="bg-well" :class="tile === 1 && tall ? 'row-span-2' : ''" />
      </div>
      <!-- Under a mouse, the picture dims and says what a click does (owner, 2026-12-12); never on touch. -->
      <span v-if="!cannotUse" class="ui-photo-cta pointer-events-none absolute inset-0 place-items-center" aria-hidden="true">
        <span class="ui-photo-cta-pill inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold">
          <AppIcon name="cart" :size="16" class="shrink-0" />
          {{ t('favorites.card.addToCart') }}
        </span>
      </span>
      <span v-if="ready" class="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-brand px-3 py-1 text-sm font-semibold text-on-brand shadow-sm">
        <AppIcon name="check" :size="14" class="shrink-0" />
        {{ t('favorites.ready') }}
      </span>
      <!-- Its mark over the picture (owner, 2026-12-12): a bolt and "Auto" when it sends on its own, else a calendar and "Scheduled";
           frosted glass in its own color, white words, Auto a raspberry red and Scheduled a deep blue, the same for every business. What Auto means is its tooltip and its spoken name. -->
      <span
        v-else-if="auto || schedule"
        :data-mark="auto ? 'auto' : 'scheduled'"
        class="absolute top-2.5 left-2.5 inline-flex h-7 items-center gap-1 ui-photo-mark rounded-full pr-3 pl-2 text-[0.8125rem] font-semibold tracking-wide"
        :role="auto ? 'img' : undefined"
        :aria-label="auto ? t('favorites.auto.label') : undefined"
        :title="auto ? t('favorites.auto.label') : undefined"
      >
        <AppIcon :name="auto ? 'bolt' : 'calendar-days'" :size="15" />
        {{ auto ? t('favorites.card.auto') : t('favorites.card.scheduled') }}
      </span>
    </button>

    <!-- Under its picture, its total at today's prices, where every product has one, and how many products (owner, 2026-12-12). -->
    <p class="mt-auto flex items-baseline justify-between gap-3 pt-3.5 pb-4">
      <span v-if="total" class="text-xl font-semibold tabular">{{ total }}</span>
      <span class="text-sm text-muted">{{ t('favorites.card.products', { n: count }, count) }}</span>
    </p>

    <!-- Each a label over its fact (owner, 2026-12-12): with a schedule, three columns, the time under the next send;
         without one, Last ordered alone, in the middle, since next and schedule cannot apply until one is set. A label is one
         line where it fits and wraps where it does not (high contrast's capitals, large text on a phone); the columns share
         their rows, so the facts stay level. -->
    <dl class="ui-picture-card-divider grid grid-rows-[auto_auto] items-start divide-x divide-line pt-3.5 text-center [&_dd]:min-h-9" :class="schedule ? 'grid-cols-3' : 'grid-cols-1'">
      <div class="row-span-2 grid min-w-0 grid-rows-subgrid justify-items-center gap-1.5 px-1">
        <dt class="quiet-label self-end text-balance">{{ t('favorites.card.last') }}</dt>
        <dd class="text-sm leading-tight whitespace-nowrap tabular" :class="last ? '' : 'text-muted'">
          <!-- At the top of its row as the other facts are; went out today, by hand or on its own: a small green check (owner, 2026-12-12). -->
          <span class="inline-flex items-center gap-1">
            {{ last ?? t('favorites.card.none') }}
            <AppIcon v-if="lastToday" name="check" :size="15" class="text-ok" />
          </span>
        </dd>
      </div>
      <div v-if="schedule" class="row-span-2 grid min-w-0 grid-rows-subgrid justify-items-center gap-1.5 px-1">
        <dt class="quiet-label self-end text-balance">{{ t('favorites.card.nextLabel') }}</dt>
        <dd class="text-sm leading-tight tabular" :class="next ? '' : 'text-muted'">
          <span class="block whitespace-nowrap">{{ next ?? t('favorites.card.none') }}</span>
          <span v-if="next && time" class="mt-0.5 block text-xs whitespace-nowrap text-muted">{{ time }}</span>
          <span v-if="skipped" class="mt-0.5 block text-xs font-medium text-waiting">{{ t('favorites.card.skippedShort', { skipped }) }}</span>
        </dd>
      </div>
      <div v-if="schedule" class="row-span-2 grid min-w-0 grid-rows-subgrid justify-items-center gap-1.5 px-1">
        <dt class="quiet-label self-end text-balance">{{ t('favorites.card.schedule') }}</dt>
        <dd class="text-sm leading-tight text-balance">
          {{ schedule }}
          <span v-if="time && !next" class="mt-0.5 block text-xs whitespace-nowrap text-muted tabular">{{ time }}</span>
        </dd>
      </div>
    </dl>
  </article>
</template>
