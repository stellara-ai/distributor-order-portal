<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { Cents } from '@core/money'

import { useFormat } from '@/shared/format'
import type { Location } from '../../model'

/**
 * The last check before an order goes, for people who can order for more than
 * one location: the location in large type, so an order never goes to the wrong
 * kitchen. People with one location never see it, so it never becomes a reflex tap.
 */
defineProps<{ location: Location; deliveryDay: string; deliveryTime?: string; productCount: number; total: Cents }>()
const emit = defineEmits<{ confirm: [] }>()

const { t } = useI18n()
const format = useFormat()
const dialog = ref<HTMLDialogElement>()

function open() {
  dialog.value?.showModal()
}

function confirm() {
  dialog.value?.close()
  emit('confirm')
}

defineExpose({ open })
</script>

<template>
  <dialog
    ref="dialog"
    class="m-0 mt-auto w-full max-w-none rounded-t-lg bg-ground p-0 text-ink shadow-float backdrop:bg-black/45 sm:m-auto sm:max-w-md sm:rounded-lg"
    aria-labelledby="confirm-location-title"
  >
    <div class="px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
      <p id="confirm-location-title" class="text-base text-muted">
        {{ t('order.confirmLocation.title') }}
      </p>
      <p class="text-3xl leading-tight font-strong text-brand-text [overflow-wrap:anywhere]">{{ location.name }}</p>
      <p class="mt-1 text-muted [overflow-wrap:anywhere]">{{ location.clientName }}</p>
      <dl class="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-line pt-4">
        <dt class="text-muted">{{ t('order.deliveryDay') }}</dt>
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
      <div class="mt-5 flex flex-col gap-2">
        <button
          type="button"
          class="raised pressable min-h-13 rounded-lg bg-brand px-4 py-2 text-base leading-tight font-normal hc:font-semibold text-on-brand [overflow-wrap:anywhere] active:bg-brand-press"
          @click="confirm"
        >
          {{ t('order.confirmLocation.send') }}
        </button>
        <!-- Focus starts here, so a second press of Enter on a keyboard cannot send without reading. -->
        <button
          type="button"
          autofocus
          class="raised pressable h-12 rounded-lg border border-key-edge bg-key font-normal hc:font-semibold active:bg-tap"
          @click="dialog?.close()"
        >
          {{ t('order.confirmLocation.back') }}
        </button>
      </div>
    </div>
  </dialog>
</template>
