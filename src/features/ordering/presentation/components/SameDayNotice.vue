<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/** The office already has an order for the chosen day: says so, and what can be done about it. */
defineProps<{
  /** The latest of them. */
  reference: string
  count: number
  day: string
  /** A sent order is being changed: saving it makes no other order. */
  changing: boolean
  /** The office has not confirmed that order, so it can take these products instead. */
  canAdd: boolean
  /** In a desk's checkout summary (owner, 2026-12-12): its choices are the buttons under it, so it only says what they are. */
  panel?: boolean
}>()
const emit = defineEmits<{ add: [] }>()

const { t } = useI18n()
</script>

<template>
  <div class="flex items-start gap-2 rounded-lg bg-waiting-tint px-3 py-2.5 text-sm text-waiting" :class="panel ? 'border border-waiting-edge/60 px-3.5 py-3' : ''" role="status">
    <AppIcon name="alert" :size="20" class="mt-0.5" />
    <div class="min-w-0 flex-1">
      <p :class="panel ? 'font-medium' : ''">
        {{ count === 1 ? t('order.sameDay.one', { reference, day }) : t('order.sameDay.many', { count, day }) }}
      </p>
      <p v-if="!changing">{{ panel && canAdd ? t('order.sameDay.choose', { reference }) : t('order.sameDay.another') }}</p>
      <div class="flex flex-wrap items-center gap-x-4">
        <button
          v-if="canAdd && !panel"
          type="button"
          class="raised pressable mt-1.5 min-h-11 rounded-lg border border-waiting-edge bg-chosen px-4 py-1.5 font-bold active:bg-waiting-tint"
          @click="emit('add')"
        >
          {{ t('order.change.addTo', { reference }) }}
        </button>
        <RouterLink
          :to="{ name: 'order-history', query: { order: reference } }"
          class="pressable inline-flex min-h-11 items-center font-bold underline underline-offset-4"
        >
          {{ t('order.sameDay.see', { reference }) }}
        </RouterLink>
      </div>
    </div>
  </div>
</template>
