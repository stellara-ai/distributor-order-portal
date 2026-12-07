<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { type CreditableLine, creditLeft, type CreditReason, creditReasons } from '@core/creditMemos'

import AppIcon from '@/shared/AppIcon.vue'
import { useFormat } from '@/shared/format'

/** A line being credited: why, how many, and for a price the price it should have been, as typed. */
export interface CreditDraft {
  reason: CreditReason
  quantity: string
  price: string
}

/**
 * One invoice line in the credit memo sheet: what was invoiced and, ticked, why it is credited, how
 * many, and for a price the right one. A line already credited in full cannot be ticked.
 */
const props = defineProps<{
  line: CreditableLine
  draft: CreditDraft | undefined
  /** This line's credit as the server will figure it; undefined while what is typed cannot be credited. */
  credit: number | undefined
  /** Why what is typed cannot be credited. */
  problem?: string
}>()
const emit = defineEmits<{ draft: [draft: CreditDraft | undefined] }>()
const { t } = useI18n()
const format = useFormat()

const left = computed(() => creditLeft(props.line))
const done = computed(() => left.value.quantity === 0 || left.value.cents === 0)
const reasonWords: Record<CreditReason, () => string> = {
  short: () => t('office.credit.reason.short'),
  damaged: () => t('office.credit.reason.damaged'),
  refused: () => t('office.credit.reason.refused'),
  price: () => t('office.credit.reason.price'),
}
const reasonWord = (reason: CreditReason) => reasonWords[reason]()

function toggle() {
  if (props.draft) emit('draft', undefined)
  else if (!done.value) emit('draft', { reason: 'short', quantity: String(left.value.quantity / 1000), price: '' })
}
const change = (fields: Partial<CreditDraft>) => props.draft && emit('draft', { ...props.draft, ...fields })
</script>

<template>
  <li class="border-b border-line py-1 last:border-b-0">
    <button type="button" class="pressable flex min-h-12 w-full items-center gap-3 py-1 text-left disabled:opacity-60" :aria-pressed="draft !== undefined" :disabled="done" @click="toggle">
      <span class="flex size-6 shrink-0 items-center justify-center rounded-full border-2" :class="draft ? 'border-brand bg-brand text-on-brand' : 'border-muted'">
        <AppIcon v-if="draft" name="check" :size="16" />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block font-semibold [overflow-wrap:anywhere]">{{ line.description }}</span>
        <span class="block text-sm text-muted">
          {{ t('office.credit.invoiced', { quantity: format.quantity(line.quantity), unit: line.unit, price: format.money(line.unitPriceCents) }) }}
          <template v-if="done">{{ t('order.summary.separator') }}{{ t('office.credit.creditedAll') }}</template>
          <template v-else-if="line.creditedCents > 0">{{ t('order.summary.separator') }}{{ t('office.credit.creditedSome', { amount: format.money(line.creditedCents) }) }}</template>
        </span>
      </span>
      <span v-if="draft && credit !== undefined" class="tabular shrink-0 font-semibold">{{ format.money(-credit) }}</span>
    </button>

    <div v-if="draft" class="pb-2 pl-9" data-vaul-no-drag>
      <div class="flex flex-wrap gap-2" role="group" :aria-label="t('office.credit.why')">
        <button
          v-for="reason in creditReasons"
          :key="reason"
          type="button"
          class="pressable min-h-11 rounded-lg px-3 font-semibold"
          :class="draft.reason === reason ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap'"
          :aria-pressed="draft.reason === reason"
          @click="change({ reason })"
        >
          {{ reasonWord(reason) }}
        </button>
      </div>
      <div class="mt-2 grid grid-cols-2 gap-3">
        <label class="block">
          <span class="quiet-label">{{ t('office.credit.quantity', { unit: line.unit }) }}</span>
          <input :value="draft.quantity" class="tabular mt-1 h-12 w-full ui-field px-3 text-base" inputmode="decimal" autocomplete="off" enterkeyhint="done" @input="change({ quantity: ($event.target as HTMLInputElement).value })" />
        </label>
        <label v-if="draft.reason === 'price'" class="block">
          <span class="quiet-label">{{ t('office.credit.rightPrice') }}</span>
          <input :value="draft.price" class="tabular mt-1 h-12 w-full ui-field px-3 text-base" inputmode="decimal" autocomplete="off" enterkeyhint="done" @input="change({ price: ($event.target as HTMLInputElement).value })" />
        </label>
      </div>
      <p v-if="problem" class="mt-1 text-sm font-semibold text-problem">{{ problem }}</p>
    </div>
  </li>
</template>
