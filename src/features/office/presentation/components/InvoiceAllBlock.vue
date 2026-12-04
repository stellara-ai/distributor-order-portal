<script setup lang="ts">
import { useId } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'
import type { OfficeOrder } from '../../model'
import BatchSummary from './BatchSummary.vue'

/** Under Ready, "Invoice all" comes after the last order: reaching it means passing every order it will invoice. */
defineProps<{ orders: OfficeOrder[]; busy: boolean; offline: boolean }>()
const emit = defineEmits<{ confirm: [] }>()

const { t } = useI18n()
const summary = useId()
</script>

<template>
  <div class="pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
    <BatchSummary :id="summary" class="mb-2 justify-center" :orders="orders" />
    <AsyncButton
      :aria-describedby="summary"
      class="raised pressable flex min-h-13 w-full items-center justify-center rounded-lg bg-brand px-5 text-base font-normal hc:font-semibold text-on-brand active:bg-brand-press disabled:bg-well disabled:text-faint"
      :busy="busy"
      :disabled="offline"
      :label="t('office.confirmAll', orders.length)"
      :busy-label="t('office.confirming')"
      @click="emit('confirm')"
    />
  </div>
</template>
