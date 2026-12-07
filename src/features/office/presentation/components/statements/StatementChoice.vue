<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { statementNumber } from '@core/statements'

import { useFormat } from '@/shared/format'

/** Which of the client's sent statements a payment answers, or none (payments-spec.md, section 9). */
defineProps<{ statements: { id: string; number: number; asOf: string }[]; chosen?: string }>()
const emit = defineEmits<{ choose: [statementId: string | undefined] }>()
const { t } = useI18n()
const format = useFormat()
const chip = (on: boolean) => (on ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap')
</script>

<template>
  <p id="payment-statement" class="quiet-label mt-3">{{ t('office.payment.statement') }}</p>
  <div class="mt-1 flex flex-wrap gap-2" role="group" aria-labelledby="payment-statement" data-vaul-no-drag>
    <button
      v-for="item in statements"
      :key="item.id"
      type="button"
      class="pressable min-h-11 rounded-lg px-3 font-semibold"
      :class="chip(chosen === item.id)"
      :aria-pressed="chosen === item.id"
      @click="emit('choose', item.id)"
    >
      {{ statementNumber(item.number) }}{{ t('order.summary.separator') }}{{ format.dayOfMonth(item.asOf) }}
    </button>
    <button type="button" class="pressable min-h-11 rounded-lg px-3 font-semibold" :class="chip(chosen === undefined)" :aria-pressed="chosen === undefined" @click="emit('choose', undefined)">
      {{ t('office.payment.noStatement') }}
    </button>
  </div>
</template>
