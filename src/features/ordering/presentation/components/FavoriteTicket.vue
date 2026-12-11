<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import BannerAction from '@/shared/BannerAction.vue'
import type { TicketShown } from './FavoriteTickets.vue'

/**
 * One favorite as a picture card (owner, 2026-12-12): its products' photos large across the top, up to
 * six, the last saying how many more; over them, whether it sends on its own or is ready; its name; its
 * days and time, and when it next sends; its count and total; and round actions: use, edit, remove (with
 * Not today when ready). Its products are listed in its details, opened by tapping the photos or the name.
 * Chosen, it takes a soft outline from the main color, never a fill.
 */
const props = defineProps<TicketShown & { locked: boolean; chosen?: boolean; desk?: boolean }>()
const emit = defineEmits<{ review: []; skip: []; edit: []; open: []; remove: [] }>()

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
</script>

<template>
  <article class="ui-card flex h-full flex-col rounded-xl p-2" :class="chosen ? 'ui-chosen-ring' : ''">
    <button type="button" class="pressable relative block w-full overflow-hidden rounded-lg text-left" :aria-label="`${t('favorites.openIt')}: ${name}`" @click="emit('open')">
      <div v-if="photos.length > 0" class="grid aspect-[16/10] gap-1" :style="layout" aria-hidden="true">
        <div v-for="(photo, index) in photos" :key="photo" class="relative bg-well" :class="index === 0 && tall ? 'row-span-2' : ''">
          <img v-if="!failed.has(photo)" :src="photo" alt="" loading="lazy" decoding="async" class="size-full object-cover" @error="failed = new Set(failed).add(photo)" />
          <span v-if="index === photos.length - 1 && more > 0" class="ui-photo-veil absolute inset-0 grid place-items-center text-2xl font-bold">
            {{ t('favorites.card.more', { n: more }) }}
          </span>
        </div>
      </div>
      <div v-else class="grid aspect-[16/10] place-items-center bg-brand-tint text-brand-text" aria-hidden="true">
        <AppIcon name="star" :size="44" />
      </div>
      <span v-if="ready" class="absolute top-2 left-2 inline-flex items-center gap-1.5 rounded-full bg-brand px-3 py-1 text-sm font-semibold text-on-brand shadow-sm">
        <AppIcon name="check" :size="14" class="shrink-0" />
        {{ t('favorites.ready') }}
      </span>
      <span v-else-if="auto" class="absolute top-2 left-2 inline-flex items-center gap-1.5 rounded-full bg-ground/90 px-3 py-1 text-sm font-semibold text-brand-text shadow-sm backdrop-blur-sm">
        <AppIcon name="clock" :size="14" class="shrink-0" />
        {{ t('favorites.auto.label') }}
      </span>
    </button>

    <div class="flex flex-1 flex-col gap-2.5 px-2 pt-3 pb-1">
      <button type="button" class="pressable -mx-1 rounded-md px-1 text-left" @click="emit('open')">
        <h3 class="text-xl leading-snug font-bold tracking-tight [overflow-wrap:anywhere]">{{ name }}</h3>
      </button>

      <p class="flex flex-wrap gap-1.5 text-sm">
        <span class="inline-flex items-center gap-1.5 rounded-full bg-well px-2.5 py-1" :class="schedule ? 'font-medium text-ink' : 'text-muted'">
          <AppIcon name="calendar" :size="14" class="shrink-0" />
          {{ schedule ?? t('favorites.noDays') }}
        </span>
        <span v-if="skipped && next" class="inline-flex items-center gap-1.5 rounded-full bg-waiting-tint px-2.5 py-1 font-medium text-waiting">
          <AppIcon name="alert" :size="14" class="shrink-0" />
          {{ t('favorites.card.skipped', { skipped, next }) }}
        </span>
        <span v-else-if="next" class="inline-flex items-center gap-1.5 rounded-full bg-ok-tint px-2.5 py-1 font-medium text-ok">
          <AppIcon name="send" :size="14" class="shrink-0" />
          {{ t('favorites.card.next', { next }) }}
        </span>
      </p>

      <div class="mt-auto flex items-end gap-2 pt-1">
        <p class="flex min-w-0 flex-1 flex-col leading-tight">
          <span class="text-sm text-muted">{{ t('favorites.products', count) }}</span>
          <span v-if="total" class="tabular text-lg font-bold">{{ total }}</span>
        </p>
        <BannerAction v-if="ready" kind="no" :label="t('favorites.notToday')" @press="emit('skip')" />
        <BannerAction kind="remove" :label="t('favorites.card.remove', { name })" @press="emit('remove')" />
        <BannerAction kind="edit" :label="t('favorites.edit', { name })" @press="emit('edit')" />
        <BannerAction
          kind="use"
          :label="ready && !desk ? t('favorites.checkAndSend') : t('favorites.card.use', { name })"
          :disabled="locked || count === 0"
          @press="emit('review')"
        />
      </div>
    </div>
  </article>
</template>
