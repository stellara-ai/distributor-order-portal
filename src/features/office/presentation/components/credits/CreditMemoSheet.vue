<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { type CreditableInvoice, creditLeft, type CreditLineInput, type CreditMemo, type CreditProblem, planCreditMemo } from '@core/creditMemos'
import { parseMoney, parseQuantity } from '@core/money'

import AsyncButton from '@/shared/AsyncButton.vue'
import { useFormat } from '@/shared/format'
import SheetDialog from '@/shared/SheetDialog.vue'
import CreditLineRow, { type CreditDraft } from './CreditLineRow.vue'

/**
 * A credit memo on a delivered invoice: tick the lines, say why (short, damaged, refused, or the
 * price), how many and, for a price, the right one. Each line shows its credit as the server will
 * figure it, then the total, and what becomes the customer's credit when the invoice owes less than
 * that. The invoice itself never changes. Above, the memos in force, each with Void; the one the
 * history opened looks chosen.
 */
const props = defineProps<{
  invoice: CreditableInvoice | undefined
  loading: boolean
  busy: boolean
  error?: string
  /** "Main kitchen · Invoice 1042": what it credits. */
  about?: string
  /** What the invoice owes now; credit beyond it is the customer's. */
  owedCents: number
  /** The memo the history opened. */
  chosen?: string
}>()
const emit = defineEmits<{ issue: [asked: { lines: CreditLineInput[]; memo: string }]; void: [memo: CreditMemo] }>()
const { t } = useI18n()
const format = useFormat()
const sheet = useTemplateRef('sheet')

const drafts = ref<Record<string, CreditDraft>>({})
const memo = ref('')
const tried = ref(false)

function open() {
  drafts.value = {}
  memo.value = ''
  tried.value = false
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

function setDraft(itemId: string, draft: CreditDraft | undefined) {
  const next = { ...drafts.value }
  if (draft) next[itemId] = draft
  else delete next[itemId]
  drafts.value = next
}

/** A line as typed, or why it cannot be read. */
function asked(itemId: string, draft: CreditDraft): CreditLineInput | 'unreadable' {
  try {
    const quantity = parseQuantity(draft.quantity)
    if (draft.reason !== 'price') return { itemId, quantity, reason: draft.reason }
    return { itemId, quantity, reason: 'price', ...(draft.price.trim() ? { priceCents: parseMoney(draft.price) } : {}) }
  } catch {
    return 'unreadable'
  }
}

const lines = computed(() => props.invoice?.lines ?? [])
const inForce = computed(() => (props.invoice?.memos ?? []).filter((item) => item.status === 'issued'))
/** Each ticked line's credit, or why it has none. */
const checked = computed(() =>
  Object.fromEntries(
    Object.entries(drafts.value).map(([itemId, draft]) => {
      const line = asked(itemId, draft)
      if (line === 'unreadable') return [itemId, { problem: 'unreadable' as const }]
      const plan = planCreditMemo(lines.value, [line])
      return [itemId, plan.ok ? { line, cents: plan.totalCents } : { problem: plan.problem }]
    }),
  ) as Record<string, { line: CreditLineInput; cents: number } | { problem: CreditProblem | 'unreadable' }>,
)
const ready = computed(() => Object.values(checked.value).flatMap((item) => ('line' in item ? [item] : [])))
const total = computed(() => ready.value.reduce((sum, item) => sum + item.cents, 0))
const allGood = computed(() => ready.value.length > 0 && ready.value.length === Object.keys(drafts.value).length)
const toCredit = computed(() => Math.max(total.value - props.owedCents, 0))

function problemWord(itemId: string): string | undefined {
  const item = checked.value[itemId]
  if (!item || 'line' in item) return undefined
  const line = lines.value.find((candidate) => candidate.itemId === itemId)
  if (item.problem === 'too_many' && line) return t('office.credit.problem.tooMany', { quantity: format.quantity(creditLeft(line).quantity) })
  if (item.problem === 'price_not_lower' && line) return t('office.credit.problem.priceNotLower', { price: format.money(line.unitPriceCents) })
  if (item.problem === 'price_missing') return t('office.credit.problem.priceMissing')
  if (item.problem === 'too_much') return t('office.credit.problem.tooMuch')
  return t('office.credit.problem.unreadable')
}

function issue() {
  tried.value = true
  if (!allGood.value) return
  emit('issue', { lines: ready.value.map((item) => item.line), memo: memo.value.trim() })
}
const shownError = computed(() => (tried.value && Object.keys(drafts.value).length === 0 ? t('office.credit.pickLine') : props.error))
</script>

<template>
  <SheetDialog ref="sheet" :title="t('office.credit.title')">
    <form class="px-4 pt-1 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:px-5 sm:pb-5" novalidate @submit.prevent="issue">
      <p v-if="about" class="text-muted [overflow-wrap:anywhere]">{{ about }}</p>
      <p class="mt-1 text-sm text-muted">{{ t('office.credit.lead') }}</p>

      <template v-if="inForce.length > 0">
        <p class="quiet-label mt-3">{{ t('office.credit.heading') }}</p>
        <ul class="mt-1 divide-y divide-line">
          <li v-for="item in inForce" :key="item.id" class="flex min-h-12 items-center gap-2 px-1" :class="item.id === chosen ? 'ui-chosen' : ''">
            <span class="tabular min-w-0 flex-1">
              <span class="font-semibold">{{ item.number }}</span>{{ t('order.summary.separator') }}{{ format.money(-item.totalCents) }}{{ t('order.summary.separator') }}{{ format.dayOfMonth(item.issuedAt.slice(0, 10)) }}
            </span>
            <button
              type="button"
              data-vaul-no-drag
              class="pressable min-h-11 shrink-0 rounded-lg px-2 font-semibold text-problem active:bg-tap"
              :aria-label="t('office.credit.voidNumber', { number: item.number })"
              @click="emit('void', item)"
            >
              {{ t('office.credit.void') }}
            </button>
          </li>
        </ul>
        <p class="quiet-label mt-4">{{ t('office.credit.another') }}</p>
      </template>

      <p v-if="loading" class="py-3 text-muted">{{ t('common.loading') }}</p>
      <p v-else-if="invoice && !invoice.creditable" class="py-3 font-semibold">{{ t('office.credit.notDelivered') }}</p>
      <p v-else-if="lines.length === 0" class="py-3 text-muted">{{ t('office.credit.noLines') }}</p>
      <ul v-else class="mt-2">
        <CreditLineRow
          v-for="line in lines"
          :key="line.itemId"
          :line="line"
          :draft="drafts[line.itemId]"
          :credit="(checked[line.itemId] as { cents?: number } | undefined)?.cents"
          :problem="problemWord(line.itemId)"
          @draft="setDraft(line.itemId, $event)"
        />
      </ul>

      <label class="mt-3 block" data-vaul-no-drag>
        <span class="quiet-label">{{ t('office.credit.note') }}</span>
        <input v-model="memo" class="mt-1 h-12 w-full ui-field px-3 text-base" maxlength="500" autocomplete="off" enterkeyhint="done" />
      </label>

      <p v-if="total > 0" class="tabular mt-4 text-lg font-semibold">{{ t('office.credit.total', { amount: format.money(total) }) }}</p>
      <p v-if="total > 0 && toCredit > 0" class="mt-1 text-sm">{{ t('office.credit.becomesCredit', { amount: format.money(toCredit) }) }}</p>
      <p v-if="shownError" class="mt-3 text-sm font-semibold text-problem" role="alert">{{ shownError }}</p>
      <div class="mt-5 flex flex-col gap-2">
        <AsyncButton
          data-vaul-no-drag
          type="submit"
          class="raised pressable min-h-12 rounded-lg bg-brand px-4 font-semibold text-on-brand active:bg-brand-press disabled:opacity-60"
          :disabled="loading || (tried && !allGood && Object.keys(drafts).length > 0)"
          :busy="busy"
          :label="total > 0 ? t('office.credit.issueAmount', { amount: format.money(total) }) : t('office.credit.issue')"
          :busy-label="t('common.saving')"
        />
        <button type="button" data-vaul-no-drag class="raised pressable min-h-12 rounded-lg border border-key-edge bg-key px-4 font-normal hc:font-semibold active:bg-tap" @click="sheet?.close()">
          {{ t('views.cancel') }}
        </button>
      </div>
    </form>
  </SheetDialog>
</template>
