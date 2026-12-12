<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import FavoriteTicket from './FavoriteTicket.vue'

export interface TicketShown {
  id: string
  name: string
  ready: boolean
  /** Its days, and the time it goes, in words. */
  schedule?: string
  time?: string
  auto: boolean
  /** When it next sends on its own, in words, and the day passed over before it, if one was set aside. */
  next?: string
  skipped?: string
  /** When it was last ordered, in words, and whether that was today (a green check beside it). */
  last?: string
  lastToday?: boolean
  /** Who kept it. */
  madeBy?: string
  /** Its products' photos, up to six, and how many products it has. */
  photos: string[]
  count: number
  /** Its products' total at today's prices, where every one has a price. */
  total?: string
}

/**
 * The Favorites tab's tickets in a grid, those ready to send first. One just taken out keeps its place
 * for a few seconds with Undo. The reminder is not here: it is the clock in the top bar.
 */
defineProps<{
  tickets: TicketShown[]
  /** The favorite just taken out, while Undo can still keep it. */
  removed?: { id: string; name: string }
  locked: boolean
  /** The one picked in the menu beside, or else the one the order was filled from, shown chosen. */
  chosen?: string
  /** On a desk its button fills the order beside instead of opening the review. */
  desk?: boolean
  /** Someone who may only look: the tickets are shown, locked, with no details. */
  viewOnly?: boolean
}>()
const emit = defineEmits<{ review: [id: string]; edit: [id: string]; undo: [] }>()

const { t } = useI18n()
</script>

<template>
  <section class="pt-1 pb-4" :aria-label="t('favorites.heading')">
    <ul class="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-5 px-4 py-1 max-sm:grid-cols-1 max-sm:gap-3 desk:px-0">
      <li v-for="ticket in tickets" :id="`favorite-${ticket.id}`" :key="ticket.id" class="scroll-mt-[calc(var(--top-bar-height,0px)+1rem)] scroll-mb-4">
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
          :chosen="chosen === ticket.id"
          :desk="desk"
          :view-only="viewOnly"
          @review="emit('review', ticket.id)"
          @edit="emit('edit', ticket.id)"
        />
      </li>
    </ul>
  </section>
</template>
