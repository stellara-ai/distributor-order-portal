<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { Outcome, Problem } from '@core/signing'

import { useFormat } from './format'
import type { SignedRecord } from './orderTypes'

/** What was recorded when the invoice was signed: by whom, what did not arrive, and the signature. */
defineProps<{ records: readonly SignedRecord[]; signature: string | undefined; /** Someone signed whose name was not known there before. */ newName?: boolean }>()

const { t } = useI18n()
const format = useFormat()

function outcomeText(outcome: Outcome): string {
  if (outcome === 'all_received') return t('signing.everything')
  if (outcome === 'exceptions') return t('signing.withProblems')
  if (outcome === 'not_checked') return t('signing.notChecked')
  return outcome === 'signed_on_paper' ? t('signing.paper') : t('signing.early')
}

function problemText(problem: Problem): string {
  if (problem === 'short') return t('signing.problem.short')
  return problem === 'damaged' ? t('signing.problem.damaged') : t('signing.problem.refused')
}
</script>

<template>
  <section class="rounded-lg bg-well px-4 py-3 text-sm">
    <div v-for="record in records" :key="record.signedAt" class="not-first:mt-3">
      <p class="font-semibold" :class="record.outcome === 'exceptions' || record.outcome === 'not_checked' ? 'text-waiting' : ''">{{ outcomeText(record.outcome) }}</p>
      <p class="text-muted [overflow-wrap:anywhere]">
        <!-- On paper the line above already says so: only when. -->
        {{ record.signerName ? t('signing.by', { name: record.signerName, time: format.dateTime(record.signedAt) }) : format.dateTime(record.signedAt) }}
      </p>
      <p v-if="record.signerName && !record.byClient" class="text-muted">{{ t('signing.ourDevice') }}</p>
      <p v-if="record.signerName && newName" class="font-semibold text-waiting">{{ t('signing.newName') }}</p>
      <ul v-if="record.problems.length > 0" class="mt-1">
        <li v-for="problem in record.problems" :key="problem.description" class="[overflow-wrap:anywhere]">
          {{ problem.description }}{{ t('order.summary.separator') }}{{ problemText(problem.problem) }}<template v-if="problem.problem === 'short'">{{ t('order.summary.separator') }}{{ t('signing.came', { delivered: format.quantity(problem.delivered), invoiced: format.quantity(problem.invoiced) }) }}</template><template v-if="problem.reason">{{ t('order.summary.separator') }}{{ problem.reason }}</template>
        </li>
      </ul>
    </div>
    <!-- On white in every appearance, as it was drawn. -->
    <img v-if="signature" :src="signature" :alt="t('signing.sign')" class="mt-2 h-20 max-w-full rounded-lg bg-white object-contain px-2" />
  </section>
</template>
