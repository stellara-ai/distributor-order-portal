<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import { vListKeys } from '@/shared/listKeys'

/**
 * The favorites down the side of a wide screen, where Products has its categories (owner,
 * 2026-12-11): All, then each favorite by name, at its end an alarm clock with a check on one that is
 * scheduled, with a lightning bolt when it sends on its own, together in one chip tinted with the main color, and a dot on one ready to send. A tap brings its card into view, chosen, and on a desk fills the order beside;
 * up and down move through them the same way (owner, 2026-12-12).
 */
defineProps<{
  favorites: { id: string; name: string; ready: boolean; scheduled: boolean; auto: boolean }[]
  chosen?: string
}>()
const emit = defineEmits<{ choose: [id: string | undefined] }>()
const { t } = useI18n()
const row = 'ui-row pressable flex min-h-11 w-full items-center gap-2 px-4 py-2 text-left text-sm leading-snug break-words active:bg-tap'
</script>

<template>
  <nav :aria-label="t('favorites.heading')" class="sticky top-[calc(var(--top-bar-height,0px)+1rem)]">
    <ul v-list-keys="{ follow: true }" class="ui-card divide-y divide-line overflow-hidden rounded-lg py-1">
      <li>
        <button type="button" :class="row" @click="emit('choose', undefined)">
          {{ t('order.filterAll') }}
        </button>
      </li>
      <li v-for="favorite in favorites" :key="favorite.id">
        <button type="button" :class="[row, chosen === favorite.id ? 'ui-chosen font-semibold' : '']" :aria-pressed="chosen === favorite.id" @click="emit('choose', favorite.id)">
          <span class="min-w-0 flex-1">{{ favorite.name }}</span>
          <span
            v-if="favorite.scheduled"
            class="inline-flex h-7 shrink-0 items-center gap-0.5 rounded-full bg-[var(--action-fill)] px-2 text-brand" role="img" :aria-label="favorite.auto ? t('favorites.auto.label') : t('favorites.card.scheduled')" :title="favorite.auto ? t('favorites.auto.label') : t('favorites.card.scheduled')">
            <AppIcon name="alarm-check" :size="16" />
            <AppIcon v-if="favorite.auto" name="bolt" :size="14" />
          </span>
          <span v-if="favorite.ready" class="size-2 shrink-0 rounded-full bg-brand" :title="t('favorites.ready')" />
        </button>
      </li>
    </ul>
  </nav>
</template>
