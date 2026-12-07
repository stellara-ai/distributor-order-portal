<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { CreditMemo } from '@core/creditMemos'

import { useFormat } from '@/shared/format'
import type { OfficeOrder } from '../../model'
import CreditMemoSheet from '../components/credits/CreditMemoSheet.vue'
import VoidCreditMemoSheet from '../components/credits/VoidCreditMemoSheet.vue'
import { useCreditAsk } from './moneyLinks'
import { useCreditMemo } from './useCreditMemo'

/**
 * A delivered order's Credit sheet and its Void, one per screen: opened by Credit in Actions, by
 * Credit memo on a desk, or by a credit memo in the history (that memo chosen). Lists the memos in
 * force with Void, then the lines to credit. Says what it did through `issued`.
 */
const props = defineProps<{ order: OfficeOrder & { payment: NonNullable<OfficeOrder['payment']> } }>()
const emit = defineEmits<{ issued: [done: { number: string; returnedCents: number }] }>()
const { t } = useI18n()
const format = useFormat()
const credit = useCreditMemo()
const sheet = useTemplateRef('sheet')
const chosen = ref<string>()

function open(memoId?: string) {
  chosen.value = memoId
  credit.start(props.order.payment.invoiceId)
  sheet.value?.open()
}
defineExpose({ open })
const asked = useCreditAsk()
watch(asked, (ask) => {
  if (ask) open(ask.memoId)
})

async function issue(input: Parameters<typeof credit.save>[0]) {
  const done = await credit.save(input)
  if (!done) return
  sheet.value?.close()
  emit('issued', done)
}

const voidSheet = useTemplateRef('voidSheet')
const voiding = ref<CreditMemo>()
function askVoid(memo: CreditMemo) {
  voiding.value = memo
  voidSheet.value?.open()
}
async function voidIt(reason: string) {
  if (voiding.value && (await credit.voidIt(voiding.value.id, reason))) {
    voidSheet.value?.close()
    sheet.value?.close()
  }
}
const about = computed(() => `${props.order.location.name}${t('order.summary.separator')}${t('office.invoiceShort', { number: credit.invoice.value?.number ?? '' })}`)
</script>

<template>
  <CreditMemoSheet
    ref="sheet"
    :invoice="credit.invoice.value"
    :loading="credit.loading.value"
    :busy="credit.busy.value"
    :error="credit.failed.value"
    :about="about"
    :owed-cents="order.payment.owedCents"
    :chosen="chosen"
    @issue="issue"
    @void="askVoid"
  />
  <VoidCreditMemoSheet
    ref="voidSheet"
    :about="voiding ? `${voiding.number}${t('order.summary.separator')}${format.money(voiding.totalCents)}` : undefined"
    :busy="credit.voidBusy.value"
    :error="credit.voidFailed.value"
    @void="voidIt"
  />
</template>
