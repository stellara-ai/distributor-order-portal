<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import { useFormat } from '@/shared/format'
import type { SendRecord } from '../../model'
import { sendEvent, type SendEvent } from './sendWords'

/**
 * A favorite's days set to send on its own, the newest first, as the office's order history draws its
 * steps: a mark in its tone on a thin line, what became of it, why, its day, and who was asked. The
 * newest three, the rest one tap away. Every send is kept, also after sending on its own is turned off.
 */
const props = defineProps<{ sends: SendRecord[]; headingId: string }>()

const FIRST = 3
const { t } = useI18n()
const format = useFormat()
const all = ref(false)
const shown = computed(() => (all.value ? props.sends : props.sends.slice(0, FIRST)).map((send) => ({ send, event: sendEvent(t, send) })))
const tones: Record<SendEvent['tone'], string> = {
  ok: 'bg-ok-tint text-ok',
  new: 'bg-new-tint text-new',
  waiting: 'bg-waiting-tint text-waiting',
  'by-office': 'bg-by-office-tint text-by-office',
  quiet: 'bg-well text-muted',
  problem: 'bg-problem-tint text-problem',
}
</script>

<template>
  <section :aria-labelledby="headingId">
    <h3 :id="headingId" class="flex items-center gap-2 text-[1.0625rem] font-medium">
      <AppIcon name="history" :size="20" class="shrink-0 text-muted" />
      {{ t('favorites.dialog.history') }}
    </h3>
    <p v-if="sends.length === 0" class="mt-3 text-sm text-muted">{{ t('favorites.auto.none') }}</p>
    <ol v-else class="mt-4">
      <li v-for="({ send, event }, index) in shown" :key="send.id" class="relative grid grid-cols-[1.875rem_minmax(0,1fr)] gap-x-3 pb-4 last:pb-0">
        <span v-if="index < shown.length - 1" class="absolute top-9 bottom-1 left-[0.9375rem] w-px -translate-x-1/2 bg-line-strong" aria-hidden="true" />
        <span class="flex size-[1.875rem] items-center justify-center rounded-lg hc:outline-1 hc:outline-current" :class="tones[event.tone]" aria-hidden="true">
          <AppIcon :name="event.icon" :size="16" />
        </span>
        <div class="min-w-0">
          <p class="flex items-baseline justify-between gap-3">
            <span class="text-sm font-medium [overflow-wrap:anywhere] hc:font-semibold">{{ event.title }}</span>
            <time :datetime="send.day" class="tabular shrink-0 text-[0.8125rem] whitespace-nowrap text-muted">{{ format.day(send.day) }}</time>
          </p>
          <p v-if="event.detail" class="text-[0.8125rem] text-muted [overflow-wrap:anywhere]">{{ event.detail }}</p>
          <p v-if="send.asked.length > 0 && send.status !== 'sent'" class="text-[0.8125rem] text-faint [overflow-wrap:anywhere]">
            {{ t('favorites.auto.asked', { names: send.asked.map((person) => person.name).join(', ') }) }}
          </p>
        </div>
      </li>
    </ol>
    <button
      v-if="sends.length > FIRST"
      type="button"
      class="pressable -mx-1 mt-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-sm font-medium text-brand-text active:bg-tap"
      :aria-expanded="all"
      @click="all = !all"
    >
      {{ all ? t('favorites.dialog.fewer') : t('favorites.dialog.allHistory') }}
      <AppIcon name="chevron-down" :size="16" class="transition-transform duration-150 motion-reduce:transition-none" :class="{ 'rotate-180': all }" />
    </button>
  </section>
</template>
