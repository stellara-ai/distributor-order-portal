<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { paymentDefaults, paymentMethods, type PaymentMethod, termsChoices } from '@core/payments'
import type { SettingKey } from '@core/settings'

import AppIcon from '@/shared/AppIcon.vue'
import { useFormat } from '@/shared/format'
import type { SettingEdit } from '../../../model/settings'
import { useMethodWords } from '../methodWords'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'
import SettingSwitchRow from './SettingSwitchRow.vue'
import StatementSettings from './StatementSettings.vue'
import { useTermsWord } from './termsWord'

/**
 * Business → Payments (payments-spec.md, section 7): the days until an invoice is due, which moves the
 * due dates of invoices still owed and so asks first, and the methods offered when a payment is
 * recorded, at least one; whether billing contacts get a receipt; the opening balance, set once on a page of its own. Then the statements' settings.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>>; /** The office's people, who may be sent statement copies. */ people: { id: string; name: string }[]; /** The opening balance once set; null before; absent while read. */ opening?: { asOf: string } | null; /** Whether this person holds Payments, which the opening balance's page asks. */ mayOpening: boolean }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()
const methodWord = useMethodWords()
const termsWord = useTermsWord()
const format = useFormat()

const terms = computed(() => props.get('payments.terms') as number)
const methods = computed(() => (Array.isArray(props.get('payments.methods')) ? (props.get('payments.methods') as PaymentMethod[]) : [...paymentDefaults.methods]))
const receipts = computed(() => props.get('payments.receipts') !== false)
const balances = computed(() => props.get('payments.customersSee') === true)
const termsOptions = computed(() => termsChoices.map((days) => ({ value: days as number, label: termsWord(days) })))

/** On or off; the last one on stays. Kept in the order they are offered. */
function flip(method: PaymentMethod) {
  const on = methods.value.includes(method)
  if (on && methods.value.length === 1) return
  emit('save', [{ key: 'payments.methods', value: paymentMethods.filter((each) => (each === method ? !on : methods.value.includes(each))) }])
}
</script>

<template>
  <div class="divide-y divide-line">
    <SettingRow :label="t('businessSettings.payments.terms')" :hint="t('businessSettings.payments.termsHint')" :saved="saved === 'payments.terms'" :error="errors['payments.terms']">
      <SettingChoice :label="t('businessSettings.payments.terms')" :options="termsOptions" :value="terms" @choose="emit('save', [{ key: 'payments.terms', value: $event }])" />
    </SettingRow>
    <SettingRow :label="t('businessSettings.payments.methods')" :hint="t('businessSettings.payments.methodsHint')" :saved="saved === 'payments.methods'" :error="errors['payments.methods']">
      <div class="flex flex-wrap gap-2" role="group" :aria-label="t('businessSettings.payments.methods')">
        <button
          v-for="method in paymentMethods"
          :key="method"
          type="button"
          class="pressable min-h-11 min-w-11 rounded-lg px-3 font-semibold"
          :class="methods.includes(method) ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap'"
          :aria-pressed="methods.includes(method)"
          :aria-disabled="methods.includes(method) && methods.length === 1 ? true : undefined"
          @click="flip(method)"
        >
          {{ methodWord(method) }}
        </button>
      </div>
    </SettingRow>
    <SettingSwitchRow :label="t('businessSettings.payments.receipts')" :hint="t('businessSettings.payments.receiptsHint')" :on="receipts" :saved="saved === 'payments.receipts'" :error="errors['payments.receipts']" @flip="emit('save', [{ key: 'payments.receipts', value: !receipts }])" />
    <SettingSwitchRow :label="t('businessSettings.own.balances')" :hint="t('businessSettings.own.balancesHint')" :on="balances" :saved="saved === 'payments.customersSee'" :error="errors['payments.customersSee']" @flip="emit('save', [{ key: 'payments.customersSee', value: !balances }])" />
    <SettingRow :label="t('businessSettings.payments.opening')" :hint="t('businessSettings.payments.openingHint')">
      <RouterLink v-if="mayOpening" :to="{ name: 'office-opening-balance' }" class="raised pressable flex min-h-12 items-center justify-between gap-2 rounded-lg border border-key-edge bg-key px-4 font-semibold active:bg-tap">
        <span>{{ opening ? t('businessSettings.payments.openingSet', { date: format.day(opening.asOf) }) : t('businessSettings.payments.openingGo') }}</span>
        <AppIcon name="chevron-right" :size="20" class="text-muted" />
      </RouterLink>
      <p v-else class="text-sm text-muted">{{ t('businessSettings.payments.openingNeeds') }}</p>
    </SettingRow>
  </div>
  <StatementSettings :get="get" :saved="saved" :errors="errors" :people="people" @save="emit('save', $event)" />
</template>
