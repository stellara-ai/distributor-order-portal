<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { useFormat } from '@/shared/format'
import type { SendRecord } from '../../model'
import { sendLine } from './sendWords'

/**
 * A favorite's days it was set to send on its own, the newest first: what became of each, why one
 * was not sent, and who was asked. So anyone at the location can look up why an order did not go.
 */
defineProps<{ sends: SendRecord[]; headingId: string }>()

const { t } = useI18n()
const format = useFormat()
</script>

<template>
  <section :aria-labelledby="headingId">
    <h3 :id="headingId" class="quiet-label font-semibold">{{ t('favorites.auto.sends') }}</h3>
    <p v-if="sends.length === 0" class="mt-1 text-sm text-muted">{{ t('favorites.auto.none') }}</p>
    <ul v-else class="mt-1 divide-y divide-line">
      <li v-for="send in sends" :key="send.id" class="flex flex-col py-1.5">
        <span class="flex items-baseline gap-3">
          <span class="tabular w-24 shrink-0 text-sm text-muted">{{ format.day(send.day) }}</span>
          <span class="min-w-0 [overflow-wrap:anywhere]" :class="send.status === 'not_sent' ? 'text-muted' : 'font-semibold'">{{ sendLine(t, send) }}</span>
        </span>
        <span v-if="send.asked.length > 0 && send.status !== 'sent'" class="ml-27 text-sm text-faint [overflow-wrap:anywhere]">{{ t('favorites.auto.asked', { names: send.asked.map((person) => person.name).join(', ') }) }}</span>
      </li>
    </ul>
  </section>
</template>
