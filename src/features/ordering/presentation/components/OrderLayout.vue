<script setup lang="ts">
import { computed, provide, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import { applyBrand } from '@/shared/brand'
import AppIcon from '@/shared/AppIcon.vue'
import { useConnection } from '@/shared/connection'
import OrderBar from './OrderBar.vue'
import OrderSummaryPanel from './OrderSummaryPanel.vue'
import { orderLockedKey, useResolveSends, useSendState } from '../views/sendState'
import TopBar from './TopBar.vue'
import { useOrder } from '../views/useOrder'

/**
 * The frame of every ordering screen: the brand bar, the connection notice,
 * the list, and the order's next step (a bar on a phone, a panel on a desktop).
 * It also settles a send whose result is unknown, on whichever screen the person
 * is: it says so, holds the order still, and asks the office whether it arrived.
 */
withDefaults(
  defineProps<{
    title: string
    /** Hide the title from sight (screen readers still get it) when the switch shows where you are. */
    titleHidden?: boolean
    back?: RouteLocationRaw
    /** Names where back goes, such as "Your usual", for screens reached from more than one list. */
    backLabel?: string
    /** The next step. No bar or panel when absent, as on the confirmation. */
    actionLabel?: string
    actionDisabled?: boolean
    actionBusy?: boolean
    actionHint?: string
    /** A second line on the action button, such as the location an order goes to. */
    actionDetail?: string
  }>(),
  { back: undefined, backLabel: undefined, actionLabel: undefined, actionHint: undefined, actionDetail: undefined },
)
const emit = defineEmits<{ action: [] }>()

const { t } = useI18n()
const online = useConnection()
const order = useOrder()

// The business's colours replace Stellara's defaults once the session arrives.
watch(() => order.session.data.value?.brand, applyBrand, { immediate: true })

const send = useSendState(order)
useResolveSends(send)
provide(orderLockedKey, send.locked)

const lockMessage = computed(() => {
  if (send.state.value === 'sending') return t('order.sendingBanner')
  if (send.state.value === 'waiting') return t('order.sendWaiting')
  if (send.state.value === 'checkFailed') return t('order.sendCheckFailed')
  return t('order.sendChecking')
})
</script>

<template>
  <div class="min-h-dvh bg-ground text-ink">
    <!-- Paints the brand colour under the status bar of an installed app while the list scrolls. -->
    <div class="fixed inset-x-0 top-0 z-30 h-[env(safe-area-inset-top,0px)] bg-bar" aria-hidden="true" />
    <TopBar :title="title" :title-hidden="titleHidden" :back="back" :back-label="backLabel" />

    <!-- A send being settled comes first: it is why the order cannot be changed just now. -->
    <div
      v-if="send.locked.value"
      class="flex items-start gap-2 bg-waiting-tint px-4 py-2.5 text-sm text-waiting"
      role="status"
    >
      <AppIcon :name="send.state.value === 'waiting' ? 'offline' : send.state.value === 'checkFailed' ? 'alert' : 'history'" :size="20" class="mt-0.5" />
      <div class="min-w-0 flex-1">
        <p class="font-semibold">{{ lockMessage }}</p>
        <p>{{ t('order.lockedNote') }}</p>
        <button
          v-if="send.state.value === 'checkFailed'"
          type="button"
          class="pressable mt-1.5 min-h-11 rounded-lg border border-waiting bg-ground px-4 font-bold active:bg-waiting-tint"
          @click="send.check"
        >
          {{ t('order.checkAgain') }}
        </button>
      </div>
    </div>
    <p
      v-else-if="!online"
      class="flex items-center gap-2 bg-waiting-tint px-4 py-2.5 text-sm font-semibold text-waiting"
      role="status"
    >
      <AppIcon name="offline" :size="20" />
      <span>{{ t('order.offline') }}</span>
    </p>
    <p
      v-else-if="!order.drafts.saved"
      class="flex items-center gap-2 bg-problem-tint px-4 py-2.5 text-sm font-semibold text-problem"
      role="alert"
    >
      <AppIcon name="alert" :size="20" />
      <span>{{ t('order.notSaved') }}</span>
    </p>
    <!-- The office is known not to have it: said plainly, until the order is sent again or this is closed. -->
    <div
      v-else-if="send.notSent.value"
      class="flex items-start gap-2 bg-waiting-tint py-1 pr-1 pl-4 text-sm font-semibold text-waiting"
      role="status"
    >
      <AppIcon name="alert" :size="20" class="mt-2.5" />
      <p class="min-w-0 flex-1 py-2">{{ t('order.notSentYet') }}</p>
      <button
        type="button"
        class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-ground/60"
        :aria-label="t('order.close')"
        @click="send.dismissNotSent"
      >
        <AppIcon name="close" :size="20" />
      </button>
    </div>

    <div
      class="mx-auto max-w-6xl desk:px-6 desk:pt-4"
      :class="
        actionLabel
          ? 'pb-[calc(7rem+env(safe-area-inset-bottom,0px))] desk:grid desk:grid-cols-[minmax(0,1fr)_22rem] desk:gap-8 desk:pb-12'
          : 'pb-12'
      "
    >
      <main class="min-w-0">
        <slot />
      </main>
      <aside v-if="actionLabel" class="hidden desk:block">
        <!--
          A screen may add its own panel above the summary on a desk, such as the past order it has open.
          The column then fits the window: that panel shrinks to its own minimum height and scrolls inside,
          the summary keeps its button in view, and only a very short window scrolls the column.
        -->
        <div
          class="sticky top-4 flex flex-col gap-4"
          :class="$slots.aside ? 'max-h-[calc(100dvh-var(--prototype-strip,0px)-8.5rem)] overflow-y-auto overscroll-contain' : ''"
        >
          <slot name="aside" />
          <OrderSummaryPanel
            class="shrink-0"
            :compact="!!$slots.aside"
            :action-label="actionLabel"
            :disabled="actionDisabled"
            :busy="actionBusy"
            :hint="actionHint"
            :detail="actionDetail"
            @action="emit('action')"
          />
        </div>
      </aside>
    </div>

    <OrderBar
      v-if="actionLabel"
      :action-label="actionLabel"
      :disabled="actionDisabled"
      :busy="actionBusy"
      :hint="actionHint"
      :detail="actionDetail"
      @action="emit('action')"
    />
  </div>
</template>
