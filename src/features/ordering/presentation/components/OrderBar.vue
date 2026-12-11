<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import BottomActionBar from '@/shared/BottomActionBar.vue'
import { useFormat } from '@/shared/format'
import type { OrderInHand } from '../../model'
import CurrentOrderDrawer from './CurrentOrderDrawer.vue'

/**
 * The bar under the thumb: products, running total and the next step, always in the
 * same place. A send being settled opens a notice above it. Phones and tablets only;
 * a desktop shows the order summary beside the list instead.
 */
const props = defineProps<{
  order: OrderInHand
  actionLabel: string
  disabled?: boolean
  busy?: boolean
  hint?: string
  detail?: string
}>()
const emit = defineEmits<{ action: []; clear: []; favorite: []; remove: [id: string]; undo: [] }>()

const { t } = useI18n()
const format = useFormat()
const drawer = useTemplateRef<InstanceType<typeof CurrentOrderDrawer>>('drawer')
const total = computed(() => format.money(props.order.summary.total))

const extras = computed(() => {
  const parts: string[] = []
  const { unpricedCount } = props.order.summary
  if (unpricedCount > 0) parts.push(t('order.summary.withoutPrice', unpricedCount))
  if (props.order.requests.length > 0) parts.push(t('order.summary.requests', props.order.requests.length))
  return parts.join(t('order.summary.separator'))
})
</script>

<template>
  <!-- On touch, it stops sticking while a note is typed on a screen marked `group/note`: beside the on-screen keyboard it would cover the note. -->
  <BottomActionBar class="pointer-coarse:group-has-[textarea:focus]/note:static desk:hidden">
    <!-- What became of the last send, above the button it was sent with. -->
    <template #notice><slot name="notice" /></template>
    <!-- Where large text leaves no room beside the button, the total takes a line of its own above it. -->
    <div class="mx-auto flex items-center gap-3 px-4 pt-2.5 @max-[22rem]/app:flex-col @max-[22rem]/app:items-stretch @max-[22rem]/app:gap-2">
      <div v-if="!order.ready" class="min-w-0 flex-1" aria-hidden="true">
        <span class="block h-4 w-24 animate-pulse rounded-lg bg-well motion-reduce:animate-none" />
        <span class="mt-1.5 block h-7 w-32 animate-pulse rounded-lg bg-well motion-reduce:animate-none" />
      </div>
      <div
        v-else
        class="min-w-0 flex-1 @max-[22rem]/app:flex @max-[22rem]/app:flex-wrap @max-[22rem]/app:items-baseline @max-[22rem]/app:justify-between @max-[22rem]/app:gap-x-3"
        aria-live="polite"
      >
        <button
          type="button"
          class="pressable pressable-inside -ml-2 max-sm:-mt-2.5 max-sm:-mb-3.5 max-sm:active:bg-transparent inline-flex min-h-11 max-w-[calc(100%+0.5rem)] items-center gap-1 rounded-lg px-2 text-sm font-semibold text-muted hover:bg-well hover:text-ink active:bg-tap"
          aria-haspopup="dialog"
          @click="drawer?.open()"
        >
          <!-- One line, so it never runs into the total below it. -->
          <span class="truncate"><template v-if="order.changing">{{ t('order.change.bar', { reference: order.changing }) }}{{ t('order.summary.separator') }}</template>{{ t('order.summary.products', order.summary.productCount) }}</span>
          <AppIcon name="chevron-right" :size="16" class="shrink-0" />
        </button>
        <!-- Never broken or cut: a very large total takes a smaller size instead. -->
        <p class="tabular leading-tight font-strong whitespace-nowrap" :class="total.length > 10 ? 'text-xl' : 'text-2xl'">{{ total }}</p>
        <p v-if="hint" class="w-full text-sm font-semibold text-problem">{{ hint }}</p>
        <p v-else-if="extras" class="w-full truncate text-xs text-muted">{{ extras }}</p>
      </div>
      <AsyncButton
        class="raised pressable flex min-h-13 max-w-[55%] min-w-32 shrink-0 flex-col items-center justify-center rounded-lg py-1.5 bg-brand px-6 text-base font-normal hc:font-semibold text-on-brand active:bg-brand-press disabled:bg-well disabled:text-faint @max-[22rem]/app:max-w-none"
        :busy="busy"
        :disabled="disabled || !order.ready"
        :busy-label="actionLabel"
        @click="emit('action')"
      >
        <span class="flex w-full min-w-0 flex-col items-center">
          <span>{{ actionLabel }}</span>
          <span v-if="detail" class="block w-full truncate text-sm leading-tight font-semibold">{{ detail }}</span>
        </span>
      </AsyncButton>
    </div>
    <CurrentOrderDrawer
      ref="drawer"
      :empty="order.empty"
      :favorites-on="order.favoritesOn"
      :clearable="order.clearable"
      :lines="order.lines"
      :requests="order.requests"
      :summary="order.summary"
      :removable="order.removable"
      :removed="order.removed"
      :favorite="order.favorite"
      :from-favorite="order.changing ? undefined : order.fromFavorite"
      :went-out="order.changing ? undefined : order.wentOut"
      @clear="emit('clear')"
      @favorite="emit('favorite')"
      @remove="emit('remove', $event)"
      @undo="emit('undo')"
    >
      <template #extra><slot name="extra" /></template>
    </CurrentOrderDrawer>
  </BottomActionBar>
</template>
