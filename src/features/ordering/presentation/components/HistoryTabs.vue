<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import PillTrack from '@/shared/PillTrack.vue'
import { pillActive, pillIdle, pillSegment } from '@/shared/pillTrack'

/** Which orders "Your orders" lists: the same switch as the one between the lists of products. */
const view = defineModel<'upcoming' | 'past'>({ required: true })

const { t } = useI18n()
const slides = ref(false)

function choose(next: 'upcoming' | 'past', event: MouseEvent) {
  slides.value = event.detail > 0
  view.value = next
}
</script>

<template>
  <PillTrack :label="t('order.historyTitle')" :second="view === 'past'" :slides="slides">
    <button type="button" :class="[pillSegment, view === 'upcoming' ? pillActive : pillIdle]" :aria-pressed="view === 'upcoming'" @click="choose('upcoming', $event)">
      {{ t('order.historyUpcoming') }}
    </button>
    <button type="button" :class="[pillSegment, view === 'past' ? pillActive : pillIdle]" :aria-pressed="view === 'past'" @click="choose('past', $event)">
      {{ t('order.historyPast') }}
    </button>
  </PillTrack>
</template>
