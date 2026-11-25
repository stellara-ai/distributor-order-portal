<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/** Which orders "Your orders" lists. */
const view = defineModel<'upcoming' | 'past'>({ required: true })

const { t } = useI18n()

const tab = 'pressable min-h-11 rounded-t-lg border-b-3 px-4 text-base max-sm:flex-1'
const active = 'border-brand font-semibold text-ink [--veil-most:0%]'
const idle = 'border-transparent text-muted'
</script>

<template>
  <div class="flex border-b border-line-strong" role="group" :aria-label="t('order.historyTitle')">
    <button type="button" :class="[tab, view === 'upcoming' ? active : idle]" :aria-pressed="view === 'upcoming'" @click="view = 'upcoming'">
      {{ t('order.historyUpcoming') }}
    </button>
    <button type="button" :class="[tab, view === 'past' ? active : idle]" :aria-pressed="view === 'past'" @click="view = 'past'">
      {{ t('order.historyPast') }}
    </button>
  </div>
</template>
