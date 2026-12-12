<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon, { type IconName } from '@/shared/AppIcon.vue'
import { vListKeys } from '@/shared/listKeys'

/** What a saved order is, one each: it sends on its own, it is scheduled (a reminder or a prompt), or it is only kept. */
export type SavedKind = 'auto' | 'scheduled' | 'favorites'

/**
 * The saved orders down the side of a wide screen, where Products has its categories (owner, 2026-12-11,
 * 2026-12-12): its heading; what to show (all, Auto-order, Scheduled, Favorites only, each with how many, one
 * kind each so none is counted twice); then each saved order of that kind by name, at its end its mark in the
 * cards' colors (a bolt when it sends on its own, a calendar when scheduled, else the bookmark), and a dot on one
 * ready to send. A tap brings its card into view, chosen, and on a desk fills the order beside; up and down move
 * through them the same way.
 */
const props = defineProps<{
  favorites: { id: string; name: string; ready: boolean; kind: SavedKind }[]
  chosen?: string
  /** The kind shown; none is all of them. */
  kind?: SavedKind
}>()
const emit = defineEmits<{ choose: [id: string | undefined]; kind: [kind: SavedKind | undefined] }>()
const { t } = useI18n()

const kinds = computed(() =>
  (
    [
      { kind: undefined, icon: 'layers', label: t('favorites.desk.kinds.all') },
      { kind: 'auto', icon: 'bolt', label: t('favorites.desk.kinds.auto'), mark: 'ui-mark-auto' },
      { kind: 'scheduled', icon: 'calendar-days', label: t('favorites.desk.kinds.scheduled'), mark: 'ui-mark-scheduled' },
      { kind: 'favorites', icon: 'bookmark', label: t('favorites.desk.kinds.favorites') },
    ] as { kind?: SavedKind; icon: IconName; label: string; mark?: string }[]
  ).map((one) => ({ ...one, count: props.favorites.filter((favorite) => !one.kind || favorite.kind === one.kind).length })),
)
const listed = computed(() => props.favorites.filter((favorite) => !props.kind || favorite.kind === props.kind))

const row =
  'ui-row flex min-h-10 w-full items-center gap-2.5 rounded-md px-3 py-1.5 text-left text-sm leading-snug break-words transition-colors duration-150 ease-out hover:bg-well active:bg-tap motion-reduce:transition-none'
</script>

<template>
  <!-- Its heading and kinds stay; only the list of orders scrolls (owner, 2026-12-12). -->
  <nav class="flex min-h-0 flex-col" :aria-label="t('favorites.desk.heading')">
    <h2 class="mb-3 shrink-0 px-3 text-[1.125rem] leading-tight font-strong tracking-[-0.015em]">{{ t('favorites.desk.heading') }}</h2>
    <ul class="shrink-0 space-y-0.5" :aria-label="t('favorites.desk.kinds.label')">
      <li v-for="one in kinds" :key="one.kind ?? 'all'">
        <button type="button" :class="[row, kind === one.kind ? 'ui-chosen font-medium hc:font-semibold' : '']" :aria-pressed="kind === one.kind" @click="emit('kind', one.kind)">
          <AppIcon :name="one.icon" :size="17" class="shrink-0" :class="one.mark ?? 'text-muted'" />
          <span class="min-w-0 flex-1">{{ one.label }}</span>
          <span class="tabular text-[0.8125rem] text-muted">{{ one.count }}</span>
        </button>
      </li>
    </ul>
    <hr class="my-3 shrink-0 border-line" />
    <ul v-list-keys="{ follow: true }" class="-mx-1 min-h-0 space-y-0.5 overflow-y-auto overscroll-contain px-1">
      <li v-for="favorite in listed" :key="favorite.id">
        <button type="button" :class="[row, chosen === favorite.id ? 'ui-chosen font-medium hc:font-semibold' : '']" :aria-pressed="chosen === favorite.id" @click="emit('choose', favorite.id)">
          <span class="min-w-0 flex-1">{{ favorite.name }}</span>
          <span v-if="favorite.ready" class="size-2 shrink-0 rounded-full bg-brand" :title="t('favorites.ready')" />
          <span
            class="inline-flex shrink-0 items-center"
            role="img"
            :aria-label="favorite.kind === 'auto' ? t('favorites.auto.label') : favorite.kind === 'scheduled' ? t('favorites.card.scheduled') : t('favorites.desk.kinds.favorites')"
            :title="favorite.kind === 'auto' ? t('favorites.auto.label') : favorite.kind === 'scheduled' ? t('favorites.card.scheduled') : undefined"
          >
            <AppIcon v-if="favorite.kind === 'auto'" name="bolt" :size="16" class="ui-mark-auto" />
            <AppIcon v-else-if="favorite.kind === 'scheduled'" name="calendar-days" :size="16" class="ui-mark-scheduled" />
            <AppIcon v-else name="bookmark" :size="16" class="text-brand-text" />
          </span>
        </button>
      </li>
    </ul>
  </nav>
</template>
