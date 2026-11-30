<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { planPrices, type PriceListDetail, type PricePlan, type PriceProblem } from '@core/priceLists'
import { parseCsv, type ProductRecord } from '@core/products'
import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'

/**
 * Bringing back a price spreadsheet: choose the CSV, see what it would set, take off and leave (the
 * plan the server runs again), then save it, all its rows or none. A price emptied takes the
 * product off the list; a product left out of the file keeps its price.
 */
const props = defineProps<{ products: ProductRecord[]; list: PriceListDetail | undefined; importing: boolean; error?: string; done?: { set: number; removed: number } }>()
const emit = defineEmits<{ import: [table: string[][]] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const picker = useTemplateRef('picker')
const table = ref<string[][]>()
const unreadable = ref(false)

function open() {
  table.value = undefined
  unreadable.value = false
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

async function chosen(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    table.value = parseCsv(await file.text())
    unreadable.value = false
  } catch {
    unreadable.value = true
  }
}

const plan = computed<PricePlan | undefined>(() => (table.value && props.list ? planPrices(props.products, props.list, table.value) : undefined))
const failing = computed(() => plan.value?.rows.filter((row) => row.kind === 'error') ?? [])
const ready = computed(() => plan.value !== undefined && plan.value.problems.length === 0 && failing.value.length === 0)
const problemWords: Record<PriceProblem, () => string> = {
  no_rows: () => t('businessSettings.prices.problems.noRows'),
  too_many_rows: () => t('businessSettings.products.problems.tooManyRows'),
  missing_column: () => t('businessSettings.prices.problems.missingColumn'),
  unknown_product: () => t('businessSettings.prices.problems.unknownProduct'),
  bad_price: () => t('businessSettings.prices.badPrice'),
  product_repeated: () => t('businessSettings.products.problems.productRepeated'),
}
const said = (problems: PriceProblem[]) => problems.map((problem) => problemWords[problem]()).join(', ')
</script>

<template>
  <SheetDialog ref="sheet" :title="t('businessSettings.prices.importTitle')">
    <div class="space-y-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
      <template v-if="done">
        <p class="text-lg font-semibold" role="status">{{ t('businessSettings.prices.imported', { set: done.set, removed: done.removed }) }}</p>
        <button type="button" class="raised pressable min-h-12 w-full rounded-lg border border-key-edge bg-key font-semibold active:bg-tap" @click="sheet?.close()">{{ t('businessSettings.products.done') }}</button>
      </template>
      <template v-else>
        <p v-if="!plan" class="text-muted">{{ t('businessSettings.prices.importHow') }}</p>
        <input ref="picker" type="file" accept=".csv,text/csv" class="sr-only" tabindex="-1" aria-hidden="true" @change="chosen" />
        <p v-if="unreadable" class="text-sm font-semibold text-problem" role="alert">{{ t('businessSettings.products.unreadable') }}</p>
        <template v-if="plan">
          <p v-if="plan.problems.length > 0" class="font-semibold text-problem" role="alert">{{ said(plan.problems) }}</p>
          <template v-else>
            <ul class="flex flex-wrap gap-x-4 gap-y-1 font-semibold" role="status">
              <li>{{ t('businessSettings.prices.toSet', plan.counts.set) }}</li>
              <li>{{ t('businessSettings.prices.toRemove', plan.counts.remove) }}</li>
              <li class="text-muted">{{ t('businessSettings.products.same', plan.counts.same) }}</li>
              <li v-if="failing.length > 0" class="text-problem">{{ t('businessSettings.products.failing', failing.length) }}</li>
            </ul>
            <ul v-if="failing.length > 0" class="divide-y divide-line rounded-lg border border-line text-sm">
              <li v-for="row in failing.slice(0, 30)" :key="row.line" class="px-3 py-2">
                <span class="font-semibold tabular-nums">{{ t('businessSettings.products.row', { line: row.line }) }}</span>
                <span v-if="row.label" class="text-muted [overflow-wrap:anywhere]">{{ t('order.summary.separator') }}{{ row.label }}</span>
                <span class="block text-problem">{{ said(row.problems) }}</span>
              </li>
            </ul>
          </template>
        </template>
        <p v-if="error" class="text-sm font-semibold text-problem" role="alert">{{ error }}</p>
        <AsyncButton
          v-if="ready && plan && plan.changes.length > 0"
          type="button"
          class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60"
          :busy="importing"
          :label="t('businessSettings.prices.importCount', plan.changes.length)"
          :busy-label="t('businessSettings.products.importing')"
          @click="table && emit('import', table)"
        />
        <p v-else-if="ready" class="font-semibold" role="status">{{ t('businessSettings.products.nothingToImport') }}</p>
        <button type="button" class="raised pressable min-h-12 w-full rounded-lg border border-key-edge bg-key font-semibold active:bg-tap" :disabled="importing" @click="picker?.click()">
          {{ plan ? t('businessSettings.products.chooseOther') : t('businessSettings.products.chooseFile') }}
        </button>
      </template>
    </div>
  </SheetDialog>
</template>
