<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { RefusedError } from '@core/orderInput'

import AsyncButton from '@/shared/AsyncButton.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import ConfirmSheet from '@/shared/ConfirmSheet.vue'
import { useFormat } from '@/shared/format'
import { useRegion } from '@/shared/region'
import { useOfficeSessionQuery, useOpeningBalanceQuery, useSetOpeningBalance } from '../../data/queries'
import OpeningInvoices from '../components/statements/OpeningInvoices.vue'
import OfficeLayout from './OfficeLayout.vue'
import { useOpeningBalance } from './useOpeningBalance'

/**
 * Business → Payments → Opening balance (payments-spec.md, section 11), set once before the first
 * statement: a day, every invoice before it ticked as already paid, those still owed unticked by hand
 * or by pasting their numbers, then one payment per client. Once set, it says when and how much; a
 * mistake is corrected by reversing that client's payment.
 */
const { t } = useI18n()
const format = useFormat()
const session = useOfficeSessionQuery()
const state = useOpeningBalanceQuery()
const { region, retry } = useRegion(state)
const set = computed(() => state.data.value)

const opening = useOpeningBalance(computed(() => session.data.value?.today))
const loading = computed(() => opening.preview.isPending.value && !opening.future.value)
const notFound = computed(() => opening.plan.value.notFound)
const confirmBody = computed(() => {
  const n = opening.plan.value.settle.length
  return n === 0 ? t('office.opening.confirmNone') : t('office.opening.confirmBody', { n, date: format.day(opening.day.value), amount: format.money(opening.settledCents.value) }, n)
})

const confirm = useTemplateRef('confirm')
const setting = useSetOpeningBalance()
const failed = ref<string>()
let requestId = crypto.randomUUID()
function ask() {
  failed.value = undefined
  requestId = crypto.randomUUID()
  confirm.value?.open()
}
async function setIt() {
  failed.value = undefined
  try {
    await setting.mutateAsync({ asOf: opening.day.value, open: opening.open.value, requestId })
    confirm.value?.close()
  } catch (error) {
    failed.value =
      error instanceof RefusedError && error.refusal === 'not_allowed'
        ? t('common.notAllowed')
        : error instanceof RefusedError && error.refusal === 'stale'
          ? t('office.opening.stale')
          : error instanceof RefusedError && error.refusal === 'invalid'
            ? t('office.opening.futureDate')
            : t('office.opening.failed')
  }
}
</script>

<template>
  <OfficeLayout :title="t('office.opening.title')" :back="{ name: 'office-settings-section', params: { section: 'payments' } }">
    <div class="mx-auto w-full max-w-[44rem] px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] desk:px-6 desk:pt-6 desk:pb-28">
      <AsyncRegion :region="region" shape="form" @retry="retry">
        <section v-if="set" class="ui-card rounded-lg p-4 desk:p-5">
          <h2 class="text-lg font-semibold">{{ t('office.opening.doneTitle', { date: format.day(set.asOf) }) }}</h2>
          <p class="tabular mt-1">{{ t('office.opening.doneBody', { n: set.payments, amount: format.money(set.cents), at: format.dateTime(set.at) }, set.payments) }}</p>
          <p class="mt-2 text-muted">{{ t('office.opening.doneHint') }}</p>
        </section>
        <template v-else>
          <p class="text-muted">{{ t('office.opening.intro') }}</p>
          <div class="ui-card mt-4 flex flex-col gap-4 rounded-lg p-4 desk:p-5">
            <label class="block">
              <span class="font-semibold">{{ t('office.opening.asOf') }}</span>
              <input type="date" class="mt-1 h-12 w-full ui-field px-3 text-base" :value="opening.day.value" :max="session.data.value?.today" @change="opening.setDay(($event.target as HTMLInputElement).value)" />
              <span class="mt-1 block text-sm" :class="opening.future.value ? 'font-semibold text-problem' : 'text-muted'">{{ opening.future.value ? t('office.opening.futureDate') : t('office.opening.asOfHint') }}</span>
            </label>
            <label class="block">
              <span class="font-semibold">{{ t('office.opening.stillOwed') }}</span>
              <textarea v-model="opening.pasted.value" rows="3" class="mt-1 w-full ui-field px-3 py-2 text-base" autocomplete="off" spellcheck="false" />
              <span class="mt-1 block text-sm text-muted">{{ t('office.opening.pasteHint') }}</span>
              <span v-if="notFound.length > 0" class="mt-1 block text-sm font-semibold text-problem [overflow-wrap:anywhere]" role="status">{{ t('office.opening.notFound', { numbers: notFound.join(', ') }) }}</span>
            </label>
          </div>
          <p v-if="loading" class="py-6 text-muted">{{ t('common.loading') }}</p>
          <p v-else-if="opening.preview.isError.value" class="py-6 font-semibold text-problem" role="alert">{{ t('office.opening.failedLoad') }}</p>
          <p v-else-if="!opening.future.value && opening.groups.value.length === 0" class="py-6 text-muted">{{ t('office.opening.none') }}</p>
          <template v-else-if="!opening.future.value">
            <p class="tabular mt-5 mb-2 font-semibold">{{ t('office.opening.summary', { n: opening.plan.value.settle.length, amount: format.money(opening.settledCents.value) }, opening.plan.value.settle.length) }}</p>
            <OpeningInvoices :groups="opening.groups.value" :is-open="opening.isOpen" @toggle="opening.toggle" />
          </template>
        </template>
      </AsyncRegion>
    </div>
    <template v-if="state.isSuccess.value && !set" #bar>
      <AsyncButton type="button" class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60" :disabled="loading || opening.future.value || opening.preview.isError.value" :busy="setting.isPending.value" :label="t('office.opening.set')" :busy-label="t('common.saving')" @click="ask" />
    </template>
    <ConfirmSheet
      ref="confirm"
      :title="t('office.opening.confirmTitle')"
      :body="confirmBody"
      :action-label="t('office.opening.set')"
      :safe-label="t('office.opening.notYet')"
      :destructive="false"
      :closes-on-confirm="false"
      :busy="setting.isPending.value"
      :busy-label="t('common.saving')"
      :error="failed"
      @confirm="setIt"
    />
  </OfficeLayout>
</template>
