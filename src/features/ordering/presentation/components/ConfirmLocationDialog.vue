<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import type { Cents } from '@core/money'

import { useFormat } from '@/shared/format'
import SheetDialog from '@/shared/SheetDialog.vue'
import type { Location } from '../../model'

/**
 * The last check before an order goes, for people who can order for more than
 * one location: the location in large type, so an order never goes to the wrong
 * kitchen. People with one location never see it, so it never becomes a reflex tap.
 */
/** `unpriced`: products without a price yet; the total leaves them out, so the sheet says so. */
defineProps<{ location: Location; deliveryDay: string; deliveryTime?: string; productCount: number; total: Cents; unpriced?: number }>()
const emit = defineEmits<{ confirm: [] }>()

const { t } = useI18n()
const format = useFormat()
const sheet = useTemplateRef('sheet')
const back = useTemplateRef<HTMLButtonElement>('back')

/** Focus starts on Back, so a second press of Enter on a keyboard cannot send without reading. */
async function open() {
  sheet.value?.open()
  await nextTick()
  requestAnimationFrame(() => requestAnimationFrame(() => back.value?.focus()))
}

function confirm() {
  sheet.value?.close()
  emit('confirm')
}

defineExpose({ open })
</script>

<template>
  <SheetDialog width="compact" ref="sheet" :title="t('order.confirmLocation.title')">
    <template #header>
      <div class="px-5 pt-2 pb-4 sm:pt-5">
        <p class="text-base text-muted">{{ t('order.confirmLocation.title') }}</p>
        <p class="text-3xl leading-tight font-strong text-brand-text [overflow-wrap:anywhere]">{{ location.name }}</p>
        <p class="mt-1 text-muted [overflow-wrap:anywhere]">{{ location.clientName }}</p>
      </div>
    </template>
    <div class="px-5 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
      <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt class="text-muted">{{ t('order.confirmLocation.day') }}</dt>
        <dd class="text-right font-semibold">{{ deliveryDay }}</dd>
        <template v-if="deliveryTime">
          <dt class="text-muted">{{ t('deliveryTime.label') }}</dt>
          <dd class="text-right font-semibold">{{ deliveryTime }}</dd>
        </template>
        <dt class="text-muted">{{ t('order.summary.productsLabel') }}</dt>
        <dd class="tabular text-right font-semibold">{{ productCount }}</dd>
        <dt class="text-muted">{{ t('order.summary.total') }}</dt>
        <dd class="tabular text-right text-lg font-bold">{{ format.money(total) }}</dd>
      </dl>
      <p v-if="unpriced" class="mt-2 text-sm text-muted">{{ t('order.summary.unpricedNote', unpriced) }}</p>
      <div class="mt-5 flex flex-col gap-2">
        <button
          type="button"
          class="raised pressable min-h-13 rounded-lg bg-brand px-4 py-2 text-base leading-tight font-normal hc:font-semibold text-on-brand [overflow-wrap:anywhere] active:bg-brand-press"
          @click="confirm"
        >
          {{ t('order.confirmLocation.send') }}
        </button>
        <button
          ref="back"
          type="button"
          data-vaul-no-drag
          class="raised pressable h-12 rounded-lg border border-key-edge bg-key font-normal hc:font-semibold active:bg-tap"
          @click="sheet?.close()"
        >
          {{ t('order.confirmLocation.back') }}
        </button>
      </div>
    </div>
  </SheetDialog>
</template>
