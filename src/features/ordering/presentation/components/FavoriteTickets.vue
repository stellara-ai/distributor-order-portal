<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import FavoriteTicket from './FavoriteTicket.vue'

export interface TicketShown {
  id: string
  name: string
  ready: boolean
  schedule?: string
  auto: boolean
  lines: { id: string; name: string; amount: string }[]
  more: number
}

/**
 * The Favorites tab's tickets in a grid, those ready to send first. One just taken out keeps its place
 * for a few seconds with Undo. Then the person's reminder, until it moves to the Action Center.
 */
defineProps<{
  tickets: TicketShown[]
  /** The favorite just taken out, while Undo can still keep it. */
  removed?: { id: string; name: string }
  locked: boolean
  /** The reminder's days and time, when it is on; absent where the business turned reminders off. */
  reminder?: string | null
}>()
const emit = defineEmits<{ review: [id: string]; skip: [id: string]; edit: [id: string]; undo: []; reminder: [] }>()

const { t } = useI18n()
</script>

<template>
  <section class="pt-1 pb-4" :aria-label="t('favorites.heading')">
    <ul class="grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-3 px-4 py-1 max-sm:grid-cols-1 max-sm:px-2 desk:px-0">
      <li v-for="ticket in tickets" :key="ticket.id">
        <p
          v-if="removed?.id === ticket.id"
          class="flex h-full min-h-24 items-center justify-between gap-3 rounded-lg border-2 border-dashed border-line px-4 py-3"
          role="status"
        >
          <span class="min-w-0 text-muted [overflow-wrap:anywhere]">{{ t('favorites.removed', { name: ticket.name }) }}</span>
          <button type="button" class="pressable min-h-11 shrink-0 rounded-lg px-3 font-semibold text-brand-text active:bg-tap" @click="emit('undo')">
            {{ t('order.remove.undo') }}
          </button>
        </p>
        <FavoriteTicket
          v-else
          v-bind="ticket"
          :locked="locked"
          @review="emit('review', ticket.id)"
          @skip="emit('skip', ticket.id)"
          @edit="emit('edit', ticket.id)"
        />
      </li>
    </ul>
    <div v-if="reminder !== undefined" class="px-4 pt-3 max-sm:px-2 desk:px-0">
      <button
        type="button"
        class="raised pressable flex min-h-14 w-full items-center gap-2 rounded-lg border border-key-edge bg-key px-4 py-2 text-left active:bg-tap md:max-w-md"
        @click="emit('reminder')"
      >
        <AppIcon name="bell" :size="20" class="shrink-0 text-muted" />
        <span class="flex min-w-0 flex-col">
          <span class="font-semibold">{{ t('favorites.reminder') }}</span>
          <span class="truncate text-sm text-muted">{{ reminder ?? t('favorites.reminderOff') }}</span>
        </span>
      </button>
    </div>
  </section>
</template>
