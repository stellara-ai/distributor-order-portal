<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import type { TicketShown } from './FavoriteTickets.vue'

/**
 * One favorite as a card on the Favorites tab, the same card as a product's: its products' photos
 * across the top, where the business shows photos; its name; when it goes; its first products, each
 * with its quantity; how many there are and their total at today's prices; and Review. The ⋯ opens
 * its name and days. Ready to send, it says so and also offers Not today. On a desk its button is Use:
 * the products go into the order beside.
 */
const props = defineProps<TicketShown & { locked: boolean; chosen?: boolean; desk?: boolean }>()
const emit = defineEmits<{ review: []; skip: []; edit: [] }>()

const { t } = useI18n()

/** Up to four photos across the top; one that fails to load leaves its tile. */
const photos = computed(() => props.lines.flatMap((line) => (line.photo ? [line.photo] : [])).slice(0, 4))
const failed = ref(new Set<string>())
const count = computed(() => props.lines.length + props.more)
</script>

<template>
  <article class="ui-card ui-lift flex h-full flex-col overflow-hidden rounded-lg" :class="chosen ? 'ui-chosen-card' : ''">
    <div v-if="photos.length > 0" class="grid shrink-0 gap-px bg-line" :style="{ gridTemplateColumns: `repeat(${photos.length}, minmax(0, 1fr))` }" aria-hidden="true">
      <div v-for="photo in photos" :key="photo" class="h-28 bg-well">
        <img v-if="!failed.has(photo)" :src="photo" alt="" loading="lazy" decoding="async" class="size-full object-cover" @error="failed = new Set(failed).add(photo)" />
      </div>
    </div>

    <div class="flex flex-1 flex-col gap-3 p-4">
      <div class="flex items-start gap-2">
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <h3 class="text-lg leading-snug font-semibold [overflow-wrap:anywhere]">{{ name }}</h3>
          <p v-if="ready" class="flex items-center gap-1.5 text-sm font-semibold text-brand-text">
            <span class="size-2 shrink-0 rounded-full bg-brand" aria-hidden="true" />
            {{ t('favorites.ready') }}
          </p>
          <p v-else-if="auto && schedule" class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span class="inline-flex items-center gap-1 rounded-full bg-brand-tint px-2 py-0.5 font-semibold text-brand-text">
              <AppIcon name="clock" :size="14" class="shrink-0" />
              {{ t('favorites.auto.label') }}
            </span>
            <span class="text-muted">{{ schedule }}</span>
          </p>
          <p v-else class="flex items-center gap-1.5 text-sm text-muted">
            <AppIcon v-if="schedule" name="clock" :size="14" class="shrink-0" />
            {{ schedule ?? t('favorites.noDays') }}
          </p>
        </div>
        <button
          type="button"
          class="pressable -mt-1.5 -mr-2 grid size-11 shrink-0 place-items-center rounded-lg text-muted active:bg-tap"
          :aria-label="t('favorites.edit', { name })"
          :title="t('favorites.editShort')"
          @click="emit('edit')"
        >
          <AppIcon name="more" :size="20" />
        </button>
      </div>

      <ul class="flex flex-col gap-2" :aria-label="t('favorites.products', count)">
        <li v-for="line in lines" :key="line.id" class="grid grid-cols-[2.5rem_minmax(0,1fr)] items-baseline gap-x-2">
          <span class="tabular text-right font-semibold text-brand-text">{{ line.quantity }}</span>
          <span class="flex min-w-0 flex-col leading-snug">
            <span class="truncate" :title="line.name">{{ line.name }}</span>
            <span class="truncate text-sm text-muted">{{ line.unit }}</span>
          </span>
        </li>
        <li v-if="more > 0" class="pl-12 text-sm text-muted">{{ t('favorites.moreProducts', more) }}</li>
      </ul>

      <div class="mt-auto flex items-center gap-3 border-t border-line pt-3">
        <p class="flex min-w-0 flex-1 flex-col leading-tight">
          <span class="text-sm text-muted">{{ t('favorites.products', count) }}</span>
          <span v-if="total" class="tabular text-lg font-semibold">{{ total }}</span>
        </p>
        <button v-if="ready" type="button" class="pressable min-h-11 shrink-0 rounded-lg px-3 font-semibold text-muted active:bg-tap" @click="emit('skip')">
          {{ t('favorites.notToday') }}
        </button>
        <button
          type="button"
          class="raised pressable min-h-11 shrink-0 rounded-lg bg-brand px-5 font-semibold text-on-brand active:bg-brand-press disabled:opacity-60"
          :disabled="locked || lines.length === 0"
          @click="emit('review')"
        >
          {{ desk ? t('favorites.useShort') : ready ? t('favorites.checkAndSend') : t('favorites.review') }}
        </button>
      </div>
    </div>
  </article>
</template>
