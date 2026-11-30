<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { readPrice, writePrice } from '@core/priceLists'
import AsyncButton from '@/shared/AsyncButton.vue'
import { useFormat } from '@/shared/format'
import SheetDialog from '@/shared/SheetDialog.vue'

/**
 * One product's price on a list: type it and save, or take the product off the list. A new price
 * reaches new orders only; an order already sent keeps the price it was ordered at.
 */
defineProps<{ saving: boolean; error?: string }>()
const emit = defineEmits<{ save: [productId: string, price: number | null] }>()
const { t } = useI18n()
const format = useFormat()
const sheet = useTemplateRef('sheet')
const input = useTemplateRef('input')

const product = ref<{ id: string; name: string; unit: string; price?: number }>()
const typed = ref('')
const tried = ref(false)
const price = computed(() => readPrice(typed.value))

async function open(chosen: { id: string; name: string; unit: string; price?: number }) {
  product.value = chosen
  typed.value = chosen.price === undefined ? '' : writePrice(chosen.price)
  tried.value = false
  sheet.value?.open()
  await nextTick()
  if (globalThis.matchMedia?.('(pointer: fine)').matches) input.value?.select()
}
defineExpose({ open, close: () => sheet.value?.close() })

function submit() {
  tried.value = true
  if (product.value && price.value !== undefined) emit('save', product.value.id, price.value)
}
</script>

<template>
  <SheetDialog ref="sheet" :title="product?.name ?? ''">
    <form class="space-y-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]" @submit.prevent="submit">
      <p v-if="product?.unit" class="text-muted [overflow-wrap:anywhere]">{{ product.unit }}</p>
      <label class="block">
        <span class="font-semibold">{{ t('businessSettings.prices.price') }}</span>
        <span class="relative mt-1 block">
          <span class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden="true">{{ t('businessSettings.prices.currency') }}</span>
          <input ref="input" v-model="typed" inputmode="decimal" autocomplete="off" class="tabular h-12 w-full rounded-lg border border-edge bg-chosen pr-3 pl-7 text-base" :aria-invalid="tried && price === undefined" aria-describedby="price-hint" />
        </span>
        <span v-if="tried && price === undefined" id="price-hint" class="mt-1 block text-sm font-semibold text-problem">{{ t('businessSettings.prices.badPrice') }}</span>
        <span v-else id="price-hint" class="mt-1 block text-sm text-muted">{{ t('businessSettings.prices.newOrdersOnly') }}</span>
      </label>
      <p v-if="error" class="text-sm font-semibold text-problem" role="alert">{{ error }}</p>
      <AsyncButton
        type="submit"
        class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60"
        :busy="saving"
        :label="price !== undefined ? t('businessSettings.prices.saveAt', { price: format.money(price) }) : t('businessSettings.prices.save')"
        :busy-label="t('common.saving')"
      />
      <button v-if="product?.price !== undefined" type="button" class="pressable min-h-11 w-full rounded-lg font-semibold text-problem active:bg-problem-tint" :disabled="saving" @click="product && emit('save', product.id, null)">
        {{ t('businessSettings.prices.takeOff') }}
      </button>
    </form>
  </SheetDialog>
</template>
