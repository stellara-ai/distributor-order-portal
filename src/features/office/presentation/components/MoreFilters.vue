<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { moreFiltersOn, type OrderSearch, type SearchHas, searchHas, type SearchPayment, searchPayments } from '@core/orderSearch'
import AppIcon from '@/shared/AppIcon.vue'
import FoldPanel from '@/shared/FoldPanel.vue'
import { revealOpened } from '@/shared/revealOpened'

/**
 * More filters, inside the filter sheet and closed until asked for (open when one is on): invoice
 * numbers from and to, the total at least and at most, a product on the order, who sent it, what it
 * has, and where its invoice stands with money (any of those picked). One row each, every one of them
 * to hold. Part of the sheet's draft: nothing moves until Show.
 */
const props = defineProps<{ search: OrderSearch; hasWords: Record<SearchHas, () => string>; paymentWords: Record<SearchPayment, () => string> }>()
const emit = defineEmits<{ change: [search: OrderSearch] }>()
const { t } = useI18n()

const on = computed(() => moreFiltersOn(props.search))
const expanded = ref(on.value > 0)
const panelId = useId()
const heading = useTemplateRef('heading')
const panel = useTemplateRef('panel')

function toggle() {
  expanded.value = !expanded.value
  if (expanded.value) void revealOpened(heading.value, () => panel.value?.content)
}

// What is typed stays as typed ("12." on the way to "12.50"); the search keeps only what reads as a number.
const typed = ref({
  invoiceFrom: props.search.invoiceFrom?.toString() ?? '',
  invoiceTo: props.search.invoiceTo?.toString() ?? '',
  totalMin: props.search.totalMin === undefined ? '' : String(props.search.totalMin / 100),
  totalMax: props.search.totalMax === undefined ? '' : String(props.search.totalMax / 100),
  product: props.search.product ?? '',
  sentBy: props.search.sentBy ?? '',
})
type NumberKey = 'invoiceFrom' | 'invoiceTo' | 'totalMin' | 'totalMax'
const readers: Record<NumberKey, (text: string) => number | undefined> = {
  invoiceFrom: (text) => (/^\d{1,15}$/.test(text) ? Number(text) : undefined),
  invoiceTo: (text) => (/^\d{1,15}$/.test(text) ? Number(text) : undefined),
  totalMin: (text) => (/^\d{1,9}(\.\d{0,2})?$/.test(text) ? Math.round(Number(text) * 100) : undefined),
  totalMax: (text) => (/^\d{1,9}(\.\d{0,2})?$/.test(text) ? Math.round(Number(text) * 100) : undefined),
}

function setNumber(key: NumberKey, text: string) {
  typed.value = { ...typed.value, [key]: text }
  const value = readers[key](text.trim().replace(/[$,]/g, ''))
  const next: OrderSearch = { ...props.search }
  if (value === undefined) delete next[key]
  else next[key] = value
  emit('change', next)
}
function setText(key: 'product' | 'sentBy', text: string) {
  typed.value = { ...typed.value, [key]: text }
  const next: OrderSearch = { ...props.search }
  const value = text.trim().slice(0, 80)
  if (value) next[key] = value
  else delete next[key]
  emit('change', next)
}
function flip(item: SearchHas) {
  const now = props.search.has ?? []
  const has = now.includes(item) ? now.filter((other) => other !== item) : searchHas.filter((other) => other === item || now.includes(other))
  const next: OrderSearch = { ...props.search }
  if (has.length > 0) next.has = has
  else delete next.has
  emit('change', next)
}

function flipPayment(item: SearchPayment) {
  const now = props.search.payment ?? []
  const payment = now.includes(item) ? now.filter((other) => other !== item) : searchPayments.filter((other) => other === item || now.includes(other))
  const next: OrderSearch = { ...props.search }
  if (payment.length > 0) next.payment = payment
  else delete next.payment
  emit('change', next)
}

const field = 'mt-1 h-12 w-full ui-field px-3 text-base'
const chip = (picked: boolean) => (picked ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap')
</script>

<template>
  <section>
    <button
      ref="heading"
      type="button"
      class="pressable flex min-h-12 w-full items-center justify-between gap-3 rounded-lg border border-edge px-3 text-left active:bg-tap"
      :aria-expanded="expanded"
      :aria-controls="panelId"
      @click="toggle"
    >
      <span class="font-semibold">{{ t('find.more.title') }}<template v-if="on > 0">{{ t('order.summary.separator') }}<span class="tabular">{{ on }}</span></template></span>
      <AppIcon name="chevron-down" :size="20" class="text-muted transition-transform duration-(--motion-fold) ease-(--ease-out-premium) motion-reduce:transition-none" :class="expanded ? 'rotate-180' : ''" />
    </button>
    <FoldPanel :id="panelId" ref="panel" :open="expanded">
    <div class="space-y-5 pt-4">
      <fieldset>
        <legend class="quiet-label">{{ t('find.more.invoices') }}</legend>
        <div class="grid grid-cols-2 gap-3">
          <label class="block">
            <span class="text-sm text-muted">{{ t('find.more.from') }}</span>
            <input :value="typed.invoiceFrom" inputmode="numeric" autocomplete="off" maxlength="15" :class="field" @input="setNumber('invoiceFrom', ($event.target as HTMLInputElement).value)" />
          </label>
          <label class="block">
            <span class="text-sm text-muted">{{ t('find.more.to') }}</span>
            <input :value="typed.invoiceTo" inputmode="numeric" autocomplete="off" maxlength="15" :class="field" @input="setNumber('invoiceTo', ($event.target as HTMLInputElement).value)" />
          </label>
        </div>
      </fieldset>
      <fieldset>
        <legend class="quiet-label">{{ t('find.more.total') }}</legend>
        <div class="grid grid-cols-2 gap-3">
          <label class="block">
            <span class="text-sm text-muted">{{ t('find.more.atLeast') }}</span>
            <input :value="typed.totalMin" inputmode="decimal" autocomplete="off" maxlength="12" :class="field" @input="setNumber('totalMin', ($event.target as HTMLInputElement).value)" />
          </label>
          <label class="block">
            <span class="text-sm text-muted">{{ t('find.more.atMost') }}</span>
            <input :value="typed.totalMax" inputmode="decimal" autocomplete="off" maxlength="12" :class="field" @input="setNumber('totalMax', ($event.target as HTMLInputElement).value)" />
          </label>
        </div>
      </fieldset>
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="block">
          <span class="quiet-label">{{ t('find.more.product') }}</span>
          <input :value="typed.product" autocomplete="off" maxlength="80" :class="field" @input="setText('product', ($event.target as HTMLInputElement).value)" />
        </label>
        <label class="block">
          <span class="quiet-label">{{ t('find.more.sentBy') }}</span>
          <input :value="typed.sentBy" autocomplete="off" maxlength="80" :class="field" @input="setText('sentBy', ($event.target as HTMLInputElement).value)" />
        </label>
      </div>
      <fieldset>
        <legend class="quiet-label mb-2">{{ t('find.more.has') }}</legend>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="item in searchHas"
            :key="item"
            type="button"
            class="pressable min-h-11 rounded-lg px-3 font-normal hc:font-semibold"
            :class="chip((search.has ?? []).includes(item))"
            :aria-pressed="(search.has ?? []).includes(item)"
            @click="flip(item)"
          >
            {{ hasWords[item]() }}
          </button>
        </div>
      </fieldset>
      <fieldset>
        <legend class="quiet-label mb-2">{{ t('find.more.payment') }}</legend>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="item in searchPayments"
            :key="item"
            type="button"
            class="pressable min-h-11 rounded-lg px-3 font-normal hc:font-semibold"
            :class="chip((search.payment ?? []).includes(item))"
            :aria-pressed="(search.payment ?? []).includes(item)"
            @click="flipPayment(item)"
          >
            {{ paymentWords[item]() }}
          </button>
        </div>
      </fieldset>
    </div>
    </FoldPanel>
  </section>
</template>
