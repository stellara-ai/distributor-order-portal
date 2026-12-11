<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import type { TicketShown } from './FavoriteTickets.vue'

/**
 * One favorite as a picture card (owner, 2026-12-12): a ••• above its picture opens its details (use,
 * name and days, remove); its products' photos, rounded, up to six, the last saying how many more,
 * with "sends on its own" or "ready" over them; its name and who kept it; and four even columns: sends on its own (a
 * check), its last send, its next, and its days and time. Tapping the picture or the name uses it, as
 * the menu beside does. Chosen, only its edge takes a soft tone of the main color: no fill, no halo. Its look is its own (`ui-favorite-card`, from `brand.favoriteCard`), not the other cards'.
 */
const props = defineProps<TicketShown & { locked: boolean; chosen?: boolean; desk?: boolean }>()
const emit = defineEmits<{ review: []; edit: [] }>()

const { t } = useI18n()

/** A photo that fails to load leaves its tile, tinted. */
const failed = ref(new Set<string>())
/** Products beyond the tiles, said over the last one. */
const more = computed(() => props.count - props.photos.length)
/** Tiles laid out by how many: one wide, side by side, or one tall beside the rest. */
const layout = computed(() => {
  const n = props.photos.length
  return { gridTemplateColumns: `repeat(${n <= 4 ? Math.min(n, 2) : 3}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${n <= 2 ? 1 : 2}, minmax(0, 1fr))` }
})
const tall = computed(() => props.photos.length === 3 || props.photos.length === 5)
const cannotUse = computed(() => props.locked || props.count === 0)
const useLabel = computed(() => (props.ready && !props.desk ? t('favorites.checkAndSend') : t('favorites.card.use', { name: props.name })))
</script>

<template>
  <article class="ui-picture-card ui-favorite-card flex h-full flex-col px-4 pt-3 pb-5" :class="chosen ? 'ui-chosen-ring' : ''">
    <div class="-mt-1.5 mb-0.5 flex justify-end">
      <button
        type="button"
        class="pressable pressable-inside -mr-1 flex size-11 items-center justify-center gap-1 rounded-full"
        :aria-label="t('favorites.card.details', { name })"
        :title="t('favorites.card.details', { name })"
        @click="emit('edit')"
      >
        <span v-for="dot in 3" :key="dot" class="ui-more-dot size-[7px] rounded-full" aria-hidden="true" />
      </button>
    </div>

    <button type="button" class="pressable relative block w-full overflow-hidden rounded-2xl text-left disabled:cursor-default" :aria-label="useLabel" :disabled="cannotUse" @click="emit('review')">
      <div v-if="photos.length > 0" class="grid aspect-[5/4] gap-1" :style="layout" aria-hidden="true">
        <div v-for="(photo, index) in photos" :key="photo" class="relative bg-well" :class="index === 0 && tall ? 'row-span-2' : ''">
          <img v-if="!failed.has(photo)" :src="photo" alt="" loading="lazy" decoding="async" class="size-full object-cover" @error="failed = new Set(failed).add(photo)" />
          <span v-if="index === photos.length - 1 && more > 0" class="ui-photo-veil absolute inset-0 grid place-items-center text-2xl font-bold">
            {{ t('favorites.card.more', { n: more }) }}
          </span>
        </div>
      </div>
      <div v-else class="grid aspect-[5/4] place-items-center bg-brand-tint text-brand-text" aria-hidden="true">
        <AppIcon name="star" :size="48" />
      </div>
      <span v-if="ready" class="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-brand px-3 py-1 text-sm font-semibold text-on-brand shadow-sm">
        <AppIcon name="check" :size="14" class="shrink-0" />
        {{ t('favorites.ready') }}
      </span>
      <!-- Scheduled: an alarm clock with a check; sending on its own adds a lightning bolt beside it (owner, 2026-12-12). -->
      <span v-else-if="schedule || auto" class="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-ground/90 px-3 py-1 text-sm font-semibold text-brand-text shadow-sm backdrop-blur-sm">
        <span class="flex shrink-0 items-center gap-0.5">
          <AppIcon name="alarm-check" :size="16" />
          <AppIcon v-if="auto" name="bolt" :size="15" filled />
        </span>
        {{ auto ? t('favorites.auto.label') : t('favorites.card.scheduled') }}
      </span>
    </button>

    <button type="button" class="pressable mx-auto mt-3 mb-4 max-w-full rounded-md px-1 text-center disabled:cursor-default" :disabled="cannotUse" tabindex="-1" @click="emit('review')">
      <h3 class="text-xl leading-snug font-bold tracking-tight [overflow-wrap:anywhere]">{{ name }}</h3>
    </button>
    <p v-if="madeBy" class="-mt-3 mb-4 truncate text-center text-sm text-muted">{{ t('favorites.card.madeBy', { name: madeBy }) }}</p>

    <dl class="ui-picture-card-divider mt-auto grid grid-cols-4 divide-x divide-line pt-3 text-center">
      <div class="flex min-w-0 flex-col items-center gap-1 px-1">
        <dt class="text-xs leading-tight text-muted">{{ t('favorites.card.auto') }}</dt>
        <dd class="grid min-h-6 place-items-center">
          <span role="img" :aria-label="auto ? t('favorites.auto.label') : t('favorites.card.autoOff')" :title="auto ? t('favorites.auto.label') : t('favorites.card.autoOff')">
            <AppIcon v-if="auto" name="bolt" :size="22" filled class="text-brand-text" />
            <AppIcon v-else name="circle-x" :size="22" class="text-muted" />
          </span>
        </dd>
      </div>
      <div class="flex min-w-0 flex-col items-center gap-1 px-1">
        <dt class="text-xs leading-tight text-muted">{{ t('favorites.card.last') }}</dt>
        <dd class="text-sm leading-tight" :class="last ? '' : 'text-muted'">{{ last ?? t('favorites.card.none') }}</dd>
      </div>
      <div class="flex min-w-0 flex-col items-center gap-1 px-1">
        <dt class="text-xs leading-tight text-muted">{{ t('favorites.card.nextLabel') }}</dt>
        <dd class="text-sm leading-tight" :class="next ? '' : 'text-muted'">
          {{ next ?? t('favorites.card.none') }}
          <span v-if="skipped" class="block text-xs font-medium text-waiting">{{ t('favorites.card.skippedShort', { skipped }) }}</span>
        </dd>
      </div>
      <div class="flex min-w-0 flex-col items-center gap-1 px-1">
        <dt class="text-xs leading-tight text-muted">{{ t('favorites.card.schedule') }}</dt>
        <dd class="text-sm leading-tight [overflow-wrap:anywhere]" :class="schedule ? '' : 'text-muted'">{{ schedule ?? t('favorites.card.none') }}</dd>
      </div>
    </dl>
  </article>
</template>
