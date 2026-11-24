<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useFormat } from '@/shared/format'
import { useOrder } from '../views/useOrder'

/**
 * The bar under the thumb: products, running total and the next step, always in the
 * same place. A send being settled opens a notice above it. Phones and tablets only;
 * a desktop shows the order summary beside the list instead.
 */
defineProps<{ actionLabel: string; disabled?: boolean; busy?: boolean; hint?: string; detail?: string }>()
const emit = defineEmits<{ action: [] }>()

const { t } = useI18n()
const format = useFormat()
const order = useOrder()

const extras = computed(() => {
  const parts: string[] = []
  const { unpricedCount } = order.summary.value
  if (unpricedCount > 0) parts.push(t('order.summary.withoutPrice', unpricedCount))
  if (order.orderedRequests.value.length > 0) parts.push(t('order.summary.requests', order.orderedRequests.value.length))
  return parts.join(t('order.summary.separator'))
})
</script>

<template>
  <!-- On touch, it stops sticking while a note is typed on a screen marked `group/note`: beside the on-screen keyboard it would cover the note. -->
  <div
    class="sticky bottom-0 z-20 pointer-coarse:group-has-[textarea:focus]/note:static border-t border-line-strong bg-ground pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] desk:hidden"
  >
    <!-- What became of the last send, above the button it was sent with. -->
    <slot name="notice" />
    <!-- Where large text leaves no room beside the button, the total takes a line of its own above it. -->
    <div class="mx-auto flex max-w-200 items-center gap-3 px-4 pt-2.5 @max-[22rem]/app:flex-col @max-[22rem]/app:items-stretch @max-[22rem]/app:gap-2">
      <div v-if="!order.ready.value" class="min-w-0 flex-1" aria-hidden="true">
        <span class="block h-4 w-24 animate-pulse rounded bg-well motion-reduce:animate-none" />
        <span class="mt-1.5 block h-7 w-32 animate-pulse rounded bg-well motion-reduce:animate-none" />
      </div>
      <div
        v-else
        class="min-w-0 flex-1 @max-[22rem]/app:flex @max-[22rem]/app:flex-wrap @max-[22rem]/app:items-baseline @max-[22rem]/app:justify-between @max-[22rem]/app:gap-x-3"
        aria-live="polite"
      >
        <p class="text-sm font-semibold text-muted">
          <template v-if="order.change.value">{{ t('order.change.bar', { reference: order.change.value.reference }) }}{{ t('order.summary.separator') }}</template>{{ t('order.summary.products', order.summary.value.productCount) }}
        </p>
        <p class="tabular text-2xl leading-tight font-bold">{{ format.money(order.summary.value.total) }}</p>
        <p v-if="hint" class="w-full text-sm font-semibold text-problem">{{ hint }}</p>
        <p v-else-if="extras" class="w-full truncate text-xs text-muted">{{ extras }}</p>
      </div>
      <button
        type="button"
        class="pressable flex min-h-13 max-w-[55%] min-w-32 shrink-0 flex-col items-center justify-center rounded-xl py-1.5 bg-brand px-6 text-lg font-bold text-on-brand active:bg-brand-press disabled:bg-well disabled:text-faint @max-[22rem]/app:max-w-none"
        :disabled="disabled || busy || !order.ready.value"
        :aria-busy="busy"
        @click="emit('action')"
      >
        <span>{{ actionLabel }}</span>
        <span v-if="detail" class="block max-w-full text-sm leading-tight font-semibold text-balance [overflow-wrap:anywhere]">{{ detail }}</span>
      </button>
    </div>
  </div>
</template>
