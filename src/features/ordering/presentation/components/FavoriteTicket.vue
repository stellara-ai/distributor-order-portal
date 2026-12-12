<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import type { TicketShown } from './FavoriteTickets.vue'

/**
 * One favorite as a picture card (owner, 2026-12-12): a ••• above its picture opens its details (use,
 * name and days, remove); its name at the top left, who kept it under it; its products' photos, rounded, up to six (flat grey ghost tiles where it has none), the last saying how many more,
 * with "ready", "⚡ Auto-order" (sends on its own) or "Scheduled" over them, then its total and how many products; and three rows,
 * each a label and its value: its next order and time, its days, and its last order (a dash where none applies). Tapping the picture or the name uses it, as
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
  <article class="ui-picture-card ui-favorite-card ui-zoom-host flex h-full flex-col p-4" :class="chosen ? 'ui-chosen-ring' : ''">
    <!-- Its name at the top left, who kept it under it, and its ••• at the right (owner, 2026-12-12). -->
    <div class="mb-3 flex items-start gap-2">
      <div class="min-w-0 flex-1 pt-1">
        <button type="button" class="pressable -mx-1 block max-w-full rounded-md px-1 text-left disabled:cursor-default" :disabled="cannotUse" tabindex="-1" @click="emit('review')">
          <h3 class="text-base leading-snug font-medium text-ink [overflow-wrap:anywhere] hc:font-semibold">{{ name }}</h3>
        </button>
        <p v-if="madeBy" class="mt-0.5 truncate text-xs text-muted">{{ t('favorites.card.madeBy', { name: madeBy }) }}</p>
      </div>
      <button
        v-if="!viewOnly"
        type="button"
        class="pressable pressable-inside -mt-1 -mr-2 flex size-11 shrink-0 items-center justify-center gap-1 rounded-full"
        :aria-label="t('favorites.card.details', { name })"
        :title="t('favorites.card.details', { name })"
        @click="emit('edit')"
      >
        <span v-for="dot in 3" :key="dot" class="ui-more-dot size-[5px] rounded-full" aria-hidden="true" />
      </button>
    </div>

    <!-- On a desk the photos are wide and low (2:1), so more cards fit; a phone keeps them taller. -->
    <button type="button" class="ui-shine pressable relative block w-full overflow-hidden rounded-xl text-left disabled:cursor-default" :aria-label="useLabel" :disabled="cannotUse" @click="emit('review')">
      <div v-if="photos.length > 0" class="ui-zoom grid aspect-[5/4] gap-0.5 desk:aspect-[2/1]" :style="layout" aria-hidden="true">
        <div v-for="(photo, index) in photos" :key="photo" class="relative bg-well" :class="index === 0 && tall ? 'row-span-2' : ''">
          <img v-if="!failed.has(photo)" :src="photo" alt="" loading="lazy" decoding="async" class="size-full object-cover" @error="failed = new Set(failed).add(photo)" />
          <span v-if="index === photos.length - 1 && more > 0" class="ui-photo-veil absolute inset-0 grid place-items-center text-xl font-semibold">
            {{ t('favorites.card.more', { n: more }) }}
          </span>
        </div>
      </div>
      <!-- No photos: ghost tiles, flat grey, laid out as photos would be (owner, 2026-12-12). -->
      <div v-else class="ui-zoom grid aspect-[5/4] gap-0.5 desk:aspect-[2/1]" :style="layout" aria-hidden="true">
        <div v-for="tile in tiles" :key="tile" class="bg-well" :class="tile === 1 && tall ? 'row-span-2' : ''" />
      </div>
      <!-- Under a mouse, the picture dims and says what a click does (owner, 2026-12-12); never on touch. -->
      <span v-if="!cannotUse" class="ui-photo-cta pointer-events-none absolute inset-0 place-items-center" aria-hidden="true">
        <span class="ui-photo-cta-pill inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold">
          <AppIcon name="cart" :size="16" class="shrink-0" />
          {{ t('favorites.card.addToCart') }}
        </span>
      </span>
      <span v-if="ready" class="absolute top-2.5 left-2.5 inline-flex h-6 items-center gap-1 rounded-full bg-brand px-2.5 text-xs font-medium text-on-brand">
        <AppIcon name="check" :size="13" class="shrink-0" />
        {{ t('favorites.ready') }}
      </span>
      <!-- Its mark over the picture (owner, 2026-12-12): a bolt and "Auto-order" when it sends on its own, else a calendar and
           "Scheduled"; a soft pill in its own tint, the same for every business. What Auto-order means is its tooltip and its spoken name. -->
      <span
        v-else-if="auto || schedule"
        :data-mark="auto ? 'auto' : 'scheduled'"
        class="ui-photo-mark absolute top-2.5 left-2.5 inline-flex h-6 items-center gap-1 rounded-full pr-2.5 pl-2 text-xs font-medium"
        :role="auto ? 'img' : undefined"
        :aria-label="auto ? t('favorites.auto.label') : undefined"
        :title="auto ? t('favorites.auto.label') : undefined"
      >
        <AppIcon :name="auto ? 'bolt' : 'calendar-days'" :size="13" />
        {{ auto ? t('favorites.card.auto') : t('favorites.card.scheduled') }}
      </span>
    </button>

    <!-- Under its picture, its total at today's prices, where every product has one, and how many products (owner, 2026-12-12). -->
    <p class="mt-auto flex items-baseline justify-between gap-3 pt-3 pb-3">
      <span v-if="total" class="text-[1.0625rem] font-medium tabular hc:font-semibold">{{ total }}</span>
      <span class="text-[0.8125rem] text-muted tabular">{{ t('favorites.card.products', { n: count }, count) }}</span>
    </p>

    <!-- Its facts, each a label and its value on one row (owner, 2026-12-12): when it next goes and at what time, its days,
         and when it last went. A dash where one does not apply (no schedule); "Never" when it has not gone yet. -->
    <dl class="ui-picture-card-divider space-y-2 pt-3 text-[0.8125rem] leading-snug">
      <div class="flex items-baseline justify-between gap-3">
        <dt class="shrink-0 text-muted">{{ t('favorites.card.nextLabel') }}</dt>
        <dd class="min-w-0 text-right tabular">
          <span :class="next ? 'font-medium hc:font-semibold' : 'text-muted'">{{ next ? (time ? `${next}${t('order.summary.separator')}${time}` : next) : t('favorites.card.none') }}</span>
          <span v-if="skipped" class="block text-xs font-medium text-waiting">{{ t('favorites.card.skippedShort', { skipped }) }}</span>
        </dd>
      </div>
      <div class="flex items-baseline justify-between gap-3">
        <dt class="shrink-0 text-muted">{{ t('favorites.card.schedule') }}</dt>
        <dd class="min-w-0 text-right" :class="schedule ? '' : 'text-muted'">
          {{ schedule ? (time && !next ? `${schedule}${t('order.summary.separator')}${time}` : schedule) : t('favorites.card.none') }}
        </dd>
      </div>
      <div class="flex items-baseline justify-between gap-3">
        <dt class="shrink-0 text-muted">{{ t('favorites.card.last') }}</dt>
        <dd class="inline-flex items-center gap-1 text-right tabular" :class="last ? '' : 'text-muted'">
          {{ last ?? t('favorites.card.never') }}
          <!-- Went out today, by hand or on its own: a small green check (owner, 2026-12-12). -->
          <AppIcon v-if="lastToday" name="check" :size="14" class="text-ok" />
        </dd>
      </div>
    </dl>
  </article>
</template>
