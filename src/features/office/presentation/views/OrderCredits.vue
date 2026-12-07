<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { useFormat } from '@/shared/format'
import type { OfficeOrder } from '../../model'
import CreditTools from './CreditTools.vue'

/**
 * Under a delivered order's invoice, for whoever keeps payments, on a desk: Credit memo, which opens
 * the Credit sheet (its memos with Void, then the lines to credit); then what it did. A phone has it
 * in Actions. Each memo itself is in the order's history.
 */
const props = defineProps<{
  order: OfficeOrder & { payment: NonNullable<OfficeOrder['payment']> }
  /** Credit is in the phone's Actions sheet, not here. */
  toolsInBar?: boolean
}>()
const { t } = useI18n()
const format = useFormat()
const tools = useTemplateRef('tools')
const issued = ref<{ number: string; returnedCents: number }>()
function start() {
  issued.value = undefined
  tools.value?.open()
}
</script>

<template>
  <div v-if="!toolsInBar" class="mt-2">
    <p v-if="issued" class="mt-1 text-sm font-semibold" role="status">
      {{ issued.returnedCents > 0 ? t('office.credit.issuedCredit', { number: issued.number, amount: format.money(issued.returnedCents) }) : t('office.credit.issued', { number: issued.number }) }}
    </p>
    <button type="button" class="raised pressable mt-2 min-h-11 rounded-lg border border-key-edge bg-key px-3 font-semibold active:bg-tap" @click="start">
      {{ t('office.credit.start') }}
    </button>
    <CreditTools ref="tools" :order="props.order" @issued="issued = $event" />
  </div>
</template>
