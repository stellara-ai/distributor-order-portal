<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { type ImportPlan, type ImportProblem, parseCsv, planImport, type ProductBook } from '@core/products'
import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'

/**
 * Bringing back a spreadsheet of products: choose the CSV, see what it would add and change (the
 * same plan the server runs again), then import it, all its rows or none. A row with a problem is
 * named with its line, so it can be found in the file and fixed.
 */
const props = defineProps<{ book: ProductBook | undefined; importing: boolean; error?: string; done?: { added: number; changed: number } }>()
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
    table.value = undefined
    unreadable.value = true
  }
}

const plan = computed<ImportPlan | undefined>(() => (table.value && props.book ? planImport(props.book, table.value) : undefined))
const failing = computed(() => plan.value?.rows.filter((row) => row.kind === 'error') ?? [])
const saving = computed(() => (plan.value ? plan.value.counts.add + plan.value.counts.change : 0))
const ready = computed(() => plan.value !== undefined && plan.value.problems.length === 0 && failing.value.length === 0)

const problemWords: Record<ImportProblem, () => string> = {
  no_rows: () => t('businessSettings.products.problems.noRows'),
  too_many_rows: () => t('businessSettings.products.problems.tooManyRows'),
  missing_column: () => t('businessSettings.products.problems.missingColumn'),
  code_missing: () => t('businessSettings.products.problems.codeMissing'),
  code_too_long: () => t('businessSettings.products.problems.codeTooLong'),
  code_repeated: () => t('businessSettings.products.problems.codeRepeated'),
  code_taken: () => t('businessSettings.products.problems.codeTaken'),
  name_missing: () => t('businessSettings.products.problems.nameMissing'),
  name_too_long: () => t('businessSettings.products.problems.nameTooLong'),
  unit_too_long: () => t('businessSettings.products.problems.unitTooLong'),
  description_too_long: () => t('businessSettings.products.problems.descriptionTooLong'),
  pack_unknown: () => t('businessSettings.products.problems.packUnknown'),
  pack_number: () => t('businessSettings.products.problems.packNumber'),
  category_missing: () => t('businessSettings.products.problems.categoryMissing'),
  yes_no: () => t('businessSettings.products.problems.yesNo'),
  unknown_id: () => t('businessSettings.products.problems.unknownId'),
  product_repeated: () => t('businessSettings.products.problems.productRepeated'),
}
const said = (problems: ImportProblem[]) => problems.map((problem) => problemWords[problem]()).join(', ')
const shownLimit = 30
</script>

<template>
  <SheetDialog ref="sheet" :title="t('businessSettings.products.importTitle')">
    <div class="space-y-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
      <template v-if="done">
        <p class="text-lg font-semibold" role="status">{{ t('businessSettings.products.imported', { added: done.added, changed: done.changed }) }}</p>
        <button type="button" class="raised pressable min-h-12 w-full rounded-lg border border-key-edge bg-key font-semibold active:bg-tap" @click="sheet?.close()">{{ t('businessSettings.products.done') }}</button>
      </template>
      <template v-else>
        <p v-if="!plan" class="text-muted">{{ t('businessSettings.products.importHow') }}</p>
        <input ref="picker" type="file" accept=".csv,text/csv" class="sr-only" tabindex="-1" aria-hidden="true" @change="chosen" />
        <p v-if="unreadable" class="text-sm font-semibold text-problem" role="alert">{{ t('businessSettings.products.unreadable') }}</p>

        <template v-if="plan">
          <p v-if="plan.problems.length > 0" class="font-semibold text-problem" role="alert">{{ said(plan.problems) }}</p>
          <template v-else>
            <ul class="flex flex-wrap gap-x-4 gap-y-1 font-semibold" role="status">
              <li>{{ t('businessSettings.products.added', plan.counts.add) }}</li>
              <li>{{ t('businessSettings.products.changed', plan.counts.change) }}</li>
              <li class="text-muted">{{ t('businessSettings.products.same', plan.counts.same) }}</li>
              <li v-if="failing.length > 0" class="text-problem">{{ t('businessSettings.products.failing', failing.length) }}</li>
            </ul>
            <p v-if="plan.newCategories.length > 0" class="text-sm text-muted [overflow-wrap:anywhere]">{{ t('businessSettings.products.newCategories', { names: plan.newCategories.join(', ') }) }}</p>
            <template v-if="failing.length > 0">
              <p class="text-sm">{{ t('businessSettings.products.fixFirst') }}</p>
              <ul class="divide-y divide-line rounded-lg border border-line text-sm">
                <li v-for="row in failing.slice(0, shownLimit)" :key="row.line" class="px-3 py-2">
                  <span class="font-semibold tabular-nums">{{ t('businessSettings.products.row', { line: row.line }) }}</span>
                  <span v-if="row.code || row.name" class="text-muted [overflow-wrap:anywhere]">{{ t('order.summary.separator') }}{{ row.code || row.name }}</span>
                  <span class="block text-problem">{{ said(row.problems) }}</span>
                </li>
              </ul>
              <p v-if="failing.length > shownLimit" class="text-sm text-muted">{{ t('businessSettings.products.more', { n: failing.length - shownLimit }) }}</p>
            </template>
          </template>
        </template>

        <p v-if="error" class="text-sm font-semibold text-problem" role="alert">{{ error }}</p>
        <AsyncButton
          v-if="ready && saving > 0"
          type="button"
          class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60"
          :busy="importing"
          :label="t('businessSettings.products.importCount', saving)"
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
