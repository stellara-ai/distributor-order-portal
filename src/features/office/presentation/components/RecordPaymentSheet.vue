<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { parseMoney } from '@core/money'
import type { IsoDate } from '@core/ordering'
import { allocate } from '@core/payments'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import { useFormat } from '@/shared/format'
import FoldPanel from '@/shared/FoldPanel.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import type { ClientOwed, OwedInvoiceLine, PaymentMethod } from '../../model/payments'
import { useMethodWords } from './methodWords'
import PaymentInvoiceRow from './PaymentInvoiceRow.vue'
import StatementChoice from './statements/StatementChoice.vue'

/**
 * Recording money a client paid (payments-spec.md, section 9): the amount, the day it came, how it was
 * paid and its check number, and the client's owed invoices, oldest first, those it pays ticked. Each
 * invoice says what the payment does to it, as the server will apply it: oldest first, the newest
 * ticked left partly paid when it is short, and what is over shown as credit before saving. Opened
 * from an order, its invoice comes first, ticked, and the client's other owed invoices fold away
 * below, for a check that pays more than one.
 */
const props = defineProps<{
  clientName: string
  owed: ClientOwed | undefined
  loading: boolean
  today: IsoDate
  busy: boolean
  error?: string
  /** The client's sent statements to choose from, latest first; none when the payment's is already known. */
  statements?: { id: string; number: number; asOf: string }[]
  statementId?: string
  /** The chosen statement's invoices, ticked where still owed. */
  statementInvoices?: string[]
}>()
const emit = defineEmits<{
  statement: [statementId: string | undefined]
  save: [payment: { amountCents: number; receivedOn: IsoDate; method: PaymentMethod; reference?: string; invoiceIds: string[] }]
}>()
const { t } = useI18n()
const format = useFormat()
const methodWord = useMethodWords()
const sheet = useTemplateRef('sheet')

const amount = ref('')
/** Until an amount is typed, it is what the ticked invoices owe. */
const typed = ref(false)
const receivedOn = ref<IsoDate>(props.today)
const method = ref<PaymentMethod>('check')
const reference = ref('')
const ticked = ref<string[]>([])
const missing = ref(false)

/** Every owed invoice ticked as soon as they are read: a payment not for one invoice or statement. */
const tickAll = ref(false)
/** Opened from an order: its invoice first, the rest folded. */
const first = ref<string[]>([])
const othersOpen = ref(false)
function open(invoiceIds: string[] | 'all', { fold = false }: { fold?: boolean } = {}) {
  tickAll.value = invoiceIds === 'all'
  first.value = fold && invoiceIds !== 'all' ? [...invoiceIds] : []
  othersOpen.value = false
  ticked.value = invoiceIds === 'all' ? [] : [...invoiceIds]
  // The client's invoices reach the sheet a render later; already read, they are ticked then.
  if (tickAll.value) void nextTick(() => tickListed(invoices.value))
  amount.value = ''
  typed.value = false
  receivedOn.value = props.today
  reference.value = ''
  missing.value = false
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

const invoices = computed(() => props.owed?.invoices ?? [])
const firstShown = computed(() => (first.value.length > 0 ? invoices.value.filter((invoice) => first.value.includes(invoice.id)) : invoices.value))
const others = computed(() => (first.value.length > 0 ? invoices.value.filter((invoice) => !first.value.includes(invoice.id)) : []))
// One the client no longer owes, or not listed: the whole list, as from Payments.
const folding = computed(() => firstShown.value.length > 0 && others.value.length > 0)
function tickListed(listed: OwedInvoiceLine[]) {
  if (!tickAll.value || listed.length === 0) return
  ticked.value = listed.map((invoice) => invoice.id)
  tickAll.value = false
}
watch(invoices, tickListed)
// Choosing a statement ticks its invoices; choosing none ticks every owed invoice, oldest first.
watch(
  () => [props.statementId, props.statementInvoices] as const,
  ([chosen, ids]) => {
    if (!props.statements?.length) return
    if (chosen === undefined) {
      tickAll.value = true
      tickListed(invoices.value)
    } else if (ids) {
      tickAll.value = false
      ticked.value = [...ids]
    }
  },
)
watch(
  () => props.owed?.methods,
  (methods) => {
    if (methods && !methods.includes(method.value)) method.value = methods[0] ?? 'check'
  },
  { immediate: true },
)
// An amount not typed follows the invoices ticked.
watch([ticked, invoices], () => {
  if (typed.value) return
  const sum = invoices.value.filter((invoice) => ticked.value.includes(invoice.id)).reduce((total, invoice) => total + invoice.owedCents, 0)
  amount.value = sum > 0 ? (sum / 100).toFixed(2) : ''
}, { deep: true })

const cents = computed(() => {
  try {
    const value = parseMoney(amount.value)
    return value > 0 ? value : undefined
  } catch {
    return undefined
  }
})
/** What the payment does, as the server will do it. */
const plan = computed(() => (cents.value === undefined ? undefined : allocate(cents.value, invoices.value.filter((invoice) => ticked.value.includes(invoice.id)))))
const paysOf = (id: string) => plan.value?.applications.find((application) => application.invoiceId === id)?.amountCents ?? 0
const short = computed(() => invoices.value.find((invoice) => ticked.value.includes(invoice.id) && paysOf(invoice.id) > 0 && paysOf(invoice.id) < invoice.owedCents))
const paysWords = (invoice: { id: string; owedCents: number }) => {
  const pays = paysOf(invoice.id)
  if (pays >= invoice.owedCents) return t('office.payment.paysAll')
  return pays > 0 ? t('office.payment.paysPart', { amount: format.money(pays) }) : t('office.payment.paysNone')
}

function toggle(id: string) {
  ticked.value = ticked.value.includes(id) ? ticked.value.filter((item) => item !== id) : [...ticked.value, id]
}

function save() {
  if (cents.value === undefined || receivedOn.value > props.today) {
    missing.value = true
    return
  }
  const said = reference.value.trim()
  emit('save', { amountCents: cents.value, receivedOn: receivedOn.value, method: method.value, ...(said ? { reference: said } : {}), invoiceIds: ticked.value.filter((id) => invoices.value.some((invoice) => invoice.id === id)) })
}
const shownError = computed(() => (missing.value ? t('office.payment.amountNeeded') : props.error))
</script>

<template>
  <SheetDialog ref="sheet" :title="t('office.payment.recordTitle')">
    <form class="px-4 pt-1 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:px-5 sm:pb-5" novalidate @submit.prevent="save">
      <p class="text-muted [overflow-wrap:anywhere]">{{ clientName }}</p>
      <StatementChoice v-if="statements && statements.length > 0" :statements="statements" :chosen="statementId" @choose="emit('statement', $event)" />
      <p v-if="owed && owed.creditCents > 0" class="mt-1 text-sm">{{ t('office.payment.creditOnFile', { amount: format.money(owed.creditCents) }) }}</p>

      <div class="mt-3 grid grid-cols-2 gap-3" data-vaul-no-drag>
        <label class="block">
          <span class="quiet-label">{{ t('office.payment.amount') }}</span>
          <input v-model="amount" class="tabular mt-1 h-12 w-full ui-field px-3 text-base" inputmode="decimal" autocomplete="off" enterkeyhint="done" @input="typed = true; missing = false" />
        </label>
        <label class="block">
          <span class="quiet-label">{{ t('office.payment.received') }}</span>
          <input v-model="receivedOn" type="date" class="mt-1 h-12 w-full ui-field px-3 text-base" :max="today" required />
        </label>
      </div>

      <p id="payment-method" class="quiet-label mt-3">{{ t('office.payment.method') }}</p>
      <div class="mt-1 flex flex-wrap gap-2" role="group" aria-labelledby="payment-method" data-vaul-no-drag>
        <button
          v-for="item in owed?.methods ?? []"
          :key="item"
          type="button"
          class="pressable min-h-11 rounded-lg px-3 font-semibold"
          :class="method === item ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap'"
          :aria-pressed="method === item"
          @click="method = item"
        >
          {{ methodWord(item) }}
        </button>
      </div>

      <label class="mt-3 block" data-vaul-no-drag>
        <span class="quiet-label">{{ method === 'check' ? t('office.payment.checkNumber') : t('office.payment.reference') }}</span>
        <input v-model="reference" class="mt-1 h-12 w-full ui-field px-3 text-base" maxlength="60" autocomplete="off" enterkeyhint="done" />
      </label>

      <p id="payment-invoices" class="quiet-label mt-4">{{ t('office.payment.invoices') }}</p>
      <p v-if="loading" class="py-3 text-muted">{{ t('common.loading') }}</p>
      <p v-else-if="invoices.length === 0" class="py-3 text-muted">{{ t('office.payment.nothingOwed') }}</p>
      <template v-else>
        <ul class="mt-1" aria-labelledby="payment-invoices" data-vaul-no-drag>
          <PaymentInvoiceRow v-for="invoice in folding ? firstShown : invoices" :key="invoice.id" :invoice="invoice" :ticked="ticked.includes(invoice.id)" :pays="plan ? paysWords(invoice) : undefined" :short="paysOf(invoice.id) < invoice.owedCents" @toggle="toggle(invoice.id)" />
        </ul>
        <template v-if="folding">
          <button type="button" class="pressable mt-2 flex min-h-11 w-full items-center gap-2 rounded-lg px-1 text-left font-semibold hover:bg-well active:bg-tap" data-vaul-no-drag :aria-expanded="othersOpen" @click="othersOpen = !othersOpen">
            <span class="min-w-0 flex-1">{{ t('office.payment.otherInvoices', { n: others.length }, others.length) }}</span>
            <AppIcon name="chevron-down" :size="18" class="shrink-0 text-muted transition-transform duration-(--motion-fold) ease-(--ease-out-premium) motion-reduce:transition-none" :class="othersOpen ? 'rotate-180' : ''" />
          </button>
          <FoldPanel :open="othersOpen">
            <ul class="mt-1" data-vaul-no-drag>
              <PaymentInvoiceRow v-for="invoice in others" :key="invoice.id" :invoice="invoice" :ticked="ticked.includes(invoice.id)" :pays="plan ? paysWords(invoice) : undefined" :short="paysOf(invoice.id) < invoice.owedCents" @toggle="toggle(invoice.id)" />
            </ul>
          </FoldPanel>
        </template>
      </template>

      <p v-if="plan && plan.creditCents > 0" class="mt-3 font-semibold">{{ t('office.payment.becomesCredit', { amount: format.money(plan.creditCents) }) }}</p>
      <p v-else-if="plan && short" class="mt-3 font-semibold">{{ t('office.payment.staysPartly', { number: short.number }) }}</p>
      <p v-if="shownError" class="mt-3 text-sm font-semibold text-problem" role="alert">{{ shownError }}</p>
      <div class="mt-5 flex flex-col gap-2">
        <AsyncButton data-vaul-no-drag type="submit" class="raised pressable min-h-12 rounded-lg bg-brand px-4 font-semibold text-on-brand active:bg-brand-press disabled:opacity-60" :disabled="loading" :busy="busy" :label="t('office.payment.save')" :busy-label="t('common.saving')" />
        <button type="button" data-vaul-no-drag class="raised pressable min-h-12 rounded-lg border border-key-edge bg-key px-4 font-normal hc:font-semibold active:bg-tap" @click="sheet?.close()">
          {{ t('views.cancel') }}
        </button>
      </div>
    </form>
  </SheetDialog>
</template>
