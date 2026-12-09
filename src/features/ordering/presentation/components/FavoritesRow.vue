<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * The location's favorites, one card each in a row that scrolls sideways, those ready to send first;
 * then the person's reminder. A card opens the favorite; the reminder opens its settings.
 */
defineProps<{
  items: { id: string; name: string; products: number; schedule?: string; ready: boolean }[]
  /** The reminder's days and time, when it is on; absent where the business turned reminders off. */
  reminder?: string | null
}>()
const emit = defineEmits<{ open: [id: string]; reminder: [] }>()

const { t } = useI18n()
</script>

<template>
  <section class="pt-1 pb-2" :aria-label="t('favorites.heading')">
    <ul class="scroll-fade-x flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] max-sm:px-1.5 desk:px-0 [&::-webkit-scrollbar]:hidden">
      <li v-for="item in items" :key="item.id" class="shrink-0">
        <button
          type="button"
          class="raised pressable flex min-h-16 w-44 flex-col items-start justify-center gap-0.5 rounded-lg border px-3 py-2 text-left"
          :class="item.ready ? 'border-brand-edge bg-chosen active:bg-brand-tint' : 'border-key-edge bg-key active:bg-tap'"
          @click="emit('open', item.id)"
        >
          <span class="flex w-full items-center gap-1.5">
            <AppIcon name="star" :size="16" filled class="text-brand-text" />
            <span class="min-w-0 truncate font-semibold">{{ item.name }}</span>
          </span>
          <span v-if="item.ready" class="text-sm font-semibold text-brand-text">{{ t('favorites.ready') }}</span>
          <span v-else class="w-full truncate text-sm text-muted">{{ item.schedule ?? t('favorites.products', item.products) }}</span>
        </button>
      </li>
      <li v-if="reminder !== undefined" class="shrink-0">
        <button
          type="button"
          class="raised pressable flex min-h-16 max-w-52 items-center gap-2 rounded-lg border border-key-edge bg-key px-3 py-2 text-left active:bg-tap"
          @click="emit('reminder')"
        >
          <AppIcon name="bell" :size="20" class="text-muted" />
          <span class="flex min-w-0 flex-col">
            <span class="font-semibold">{{ t('favorites.reminder') }}</span>
            <span class="truncate text-sm text-muted">{{ reminder ?? t('favorites.reminderOff') }}</span>
          </span>
        </button>
      </li>
    </ul>
  </section>
</template>
