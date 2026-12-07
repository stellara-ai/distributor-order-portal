<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { LineProblemKind } from '@core/signing'

import { useFormat } from './format'
import type { SignedRecord } from './orderTypes'

/** What was recorded when the invoice was signed: by whom, what did not arrive, and the signature. */
const props = defineProps<{
  records: readonly SignedRecord[]
  signature: string | undefined
  /** Someone signed whose name was not known there before. */
  newName?: boolean
  /** That new name gave no email: they cannot be told. */
  newNameUntold?: boolean
  /** Only what the order's history does not say: where it was signed, what did not arrive, and the signature. */
  details?: boolean
}>()

const { t } = useI18n()
/** With `details`, a record that says nothing more is not shown at all. */
const shown = computed(() => (props.details ? props.records.filter((record) => (record.signerName && !record.byClient) || record.problems.length > 0 || record.comment || record.reason) : props.records))
const format = useFormat()
/** A signature was drawn: its frame is kept from the start, so the image fills a space already there. */
const signed = computed(() => props.records.some((record) => record.signaturePath))

function outcomeText({ outcome, reason }: SignedRecord): string {
  if (outcome === 'signed') return reason ?? t('order.timeline.signedFor')
  if (outcome === 'all_received') return t('signing.everything')
  if (outcome === 'exceptions') return t('signing.withProblems')
  if (outcome === 'not_checked') return t('signing.notChecked')
  return outcome === 'signed_on_paper' ? t('signing.paper') : t('signing.early')
}

function problemText(problem: LineProblemKind): string {
  if (problem === 'short') return t('signing.problem.short')
  if (problem === 'unticked') return t('signing.problem.unticked')
  return problem === 'damaged' ? t('signing.problem.damaged') : t('signing.problem.refused')
}
</script>

<template>
  <section v-if="shown.length > 0 || signature || signed" class="rounded-lg bg-well px-4 py-3 text-sm">
    <div v-for="record in shown" :key="record.signedAt" class="not-first:mt-3">
      <p v-if="!details" class="font-semibold" :class="record.outcome === 'exceptions' || record.outcome === 'not_checked' ? 'text-waiting' : ''">{{ outcomeText(record) }}</p>
      <p v-if="details && record.reason" class="font-semibold [overflow-wrap:anywhere]">{{ record.reason }}</p>
      <p v-if="!details" class="text-muted [overflow-wrap:anywhere]">
        <!-- On paper the line above already says so: only when. -->
        {{ record.signerName ? t('signing.by', { name: record.signerName, time: format.dateTime(record.signedAt) }) : format.dateTime(record.signedAt) }}
      </p>
      <p v-if="record.signerName && !record.byClient" class="text-muted">{{ t('signing.ourDevice') }}</p>
      <p v-if="record.signerName && newName" class="font-semibold text-waiting">{{ newNameUntold ? t('signing.newNameUntold') : t('signing.newName') }}</p>
      <p v-if="record.comment" class="mt-1 [overflow-wrap:anywhere]">{{ t('signing.commentSaid', { comment: record.comment }) }}</p>
      <ul v-if="record.problems.length > 0" class="mt-1">
        <li v-for="problem in record.problems" :key="problem.description" class="[overflow-wrap:anywhere]">
          {{ problem.description }}{{ t('order.summary.separator') }}{{ problemText(problem.problem) }}<template v-if="problem.problem === 'short'">{{ t('order.summary.separator') }}{{ t('signing.came', { delivered: format.quantity(problem.delivered), invoiced: format.quantity(problem.invoiced) }) }}</template><template v-if="problem.reason">{{ t('order.summary.separator') }}{{ problem.reason }}</template>
        </li>
      </ul>
    </div>
    <!-- On white in every appearance, as it was drawn. -->
    <img v-if="signature" :src="signature" :alt="t('signing.sign')" :class="shown.length > 0 ? 'mt-2' : ''" class="h-20 max-w-full rounded-lg bg-paper object-contain px-2" />
    <span v-else-if="signed" :class="shown.length > 0 ? 'mt-2' : ''" class="block h-20 w-48 max-w-full animate-pulse rounded-lg bg-paper motion-reduce:animate-none" aria-hidden="true" />
  </section>
</template>
