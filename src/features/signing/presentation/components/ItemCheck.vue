<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { isMarkComplete, type LineMark, type Problem, problems } from '@core/signing'

import AppIcon from '@/shared/AppIcon.vue'
import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import { displayCase } from '@/shared/productName'
import type { SignableLine } from '../../model'

/**
 * Ticking what arrived. What did not says how (short, damaged or refused) and why, where the
 * business asks; where it does not, a line left unticked is kept as not ticked.
 */
const props = defineProps<{ lines: readonly SignableLine[]; arrived: ReadonlySet<string>; marks: Readonly<Record<string, LineMark>>; problemTypes: boolean }>()
const emit = defineEmits<{ arrive: [id: string, arrived: boolean]; all: []; mark: [id: string, mark: LineMark] }>()

const { t, locale } = useI18n()
const format = useFormat()

function problemName(problem: Problem): string {
  if (problem === 'short') return t('signing.problem.short')
  return problem === 'damaged' ? t('signing.problem.damaged') : t('signing.problem.refused')
}

function choose(line: SignableLine, problem: Problem) {
  const now = props.marks[line.id]
  emit('mark', line.id, { problem, delivered: now?.delivered ?? 0, reason: now?.reason ?? '' })
}

function change(id: string, more: Partial<LineMark>) {
  const now = props.marks[id]
  if (now) emit('mark', id, { ...now, ...more })
}
</script>

<template>
  <div>
    <button type="button" class="pressable min-h-12 w-full rounded-lg border border-key-edge bg-key px-4 font-semibold active:bg-tap" @click="emit('all')">{{ t('signing.selectAll') }}</button>
    <ul class="mt-3 space-y-2">
      <li v-for="line in lines" :key="line.id" class="rounded-lg border bg-ground" :class="arrived.has(line.id) ? 'border-brand-edge' : 'border-line-strong'">
        <button type="button" class="flex min-h-14 w-full items-center gap-3 rounded-lg px-3 py-2 text-left active:bg-tap" :aria-pressed="arrived.has(line.id)" @click="emit('arrive', line.id, !arrived.has(line.id))">
          <span class="flex size-8 shrink-0 items-center justify-center rounded-lg border-2" :class="arrived.has(line.id) ? 'border-brand bg-brand text-on-brand' : 'border-line-strong'" aria-hidden="true">
            <AppIcon v-if="arrived.has(line.id)" name="check" :size="20" />
          </span>
          <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <span class="tabular font-semibold">{{ format.quantity(line.quantity) }}</span> {{ displayCase(line.name[locale as AppLocale]) }}
            <span class="block text-sm text-muted">{{ displayCase(line.unit[locale as AppLocale]) }}</span>
          </span>
        </button>
        <div v-if="problemTypes && !arrived.has(line.id)" class="space-y-2 border-t border-line px-3 py-3">
          <div class="flex flex-wrap gap-2" role="group" :aria-label="t('signing.whatHappened', { product: displayCase(line.name[locale as AppLocale]) })">
            <button
              v-for="problem in problems"
              :key="problem"
              type="button"
              class="pressable min-h-11 flex-1 rounded-lg border px-3 font-semibold"
              :class="marks[line.id]?.problem === problem ? 'border-brand bg-brand text-on-brand' : 'border-key-edge bg-key active:bg-tap'"
              :aria-pressed="marks[line.id]?.problem === problem"
              @click="choose(line, problem)"
            >
              {{ problemName(problem) }}
            </button>
          </div>
          <label v-if="marks[line.id]?.problem === 'short'" class="flex items-center gap-3">
            <span class="flex-1">{{ t('signing.howMany') }}</span>
            <input
              type="number"
              inputmode="decimal"
              min="0"
              step="any"
              class="h-12 w-24 ui-field px-3 text-right text-base"
              :value="(marks[line.id]?.delivered ?? 0) / 1000"
              @input="change(line.id, { delivered: Math.round(Number(($event.target as HTMLInputElement).value) * 1000) })"
            />
          </label>
          <label v-if="marks[line.id]" class="block">
            <span class="quiet-label">{{ t('signing.reason') }}</span>
            <input
              type="text"
              maxlength="200"
              class="mt-1 h-12 w-full ui-field px-3 text-base"
              :value="marks[line.id]?.reason"
              @input="change(line.id, { reason: ($event.target as HTMLInputElement).value })"
            />
          </label>
          <p v-if="!isMarkComplete(line, marks[line.id])" class="text-sm font-semibold text-waiting">{{ t('signing.needsMark') }}</p>
        </div>
      </li>
    </ul>
  </div>
</template>
