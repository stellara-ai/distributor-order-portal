<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { hasSomethingToInvoice, waitsForPrice } from '@core/invoicing'
import AsyncButton from '@/shared/AsyncButton.vue'
import type { OfficeOrder } from '../../model'

/**
 * The bar of an order whose invoice is being corrected: what is being corrected and why, then the
 * one way on, issuing it (a new number replacing the voided one, or the revised one under its
 * number). Something without a price waits for it, as invoicing does.
 */
const props = defineProps<{ order: OfficeOrder & { correcting: NonNullable<OfficeOrder['correcting']> }; busy: boolean; disabled: boolean; failed: boolean }>()
const emit = defineEmits<{ reissue: [] }>()
const { t } = useI18n()

const blocked = computed(() => !hasSomethingToInvoice(props.order) || waitsForPrice(props.order))
const label = computed(() => (props.order.correcting.method === 'revise' ? t('office.correction.issueRevised', { number: props.order.correcting.number }) : t('office.correction.issueNew')))
</script>

<template>
  <div>
    <p class="mb-2 text-center text-sm [overflow-wrap:anywhere]" :class="failed ? 'font-semibold text-problem' : 'text-muted'" :role="failed ? 'alert' : undefined">
      {{ failed ? t('office.correction.issueFailed') : blocked ? t('office.correction.needsPrice') : t('office.correction.hint') }}
    </p>
    <AsyncButton
      class="raised pressable flex min-h-13 w-full items-center justify-center rounded-lg bg-brand px-3 text-base font-normal text-on-brand hc:font-semibold active:bg-brand-press disabled:bg-well disabled:text-faint"
      :busy="busy"
      :disabled="disabled || blocked"
      :label="label"
      :busy-label="t('office.correction.issuing')"
      @click="emit('reissue')"
    />
  </div>
</template>
