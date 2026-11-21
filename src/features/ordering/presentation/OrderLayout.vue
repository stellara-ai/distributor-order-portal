<script setup lang="ts">
import { watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import { applyBrand } from '@/app/brand'
import AppIcon from '@/shared/AppIcon.vue'
import { useConnection } from '@/shared/connection'
import OrderBar from './OrderBar.vue'
import OrderSummaryPanel from './OrderSummaryPanel.vue'
import TopBar from './TopBar.vue'
import { useOrder } from './useOrder'

/**
 * The frame of every ordering screen: the brand bar, the connection notice,
 * the list, and the order's next step (a bar on a phone, a panel on a desktop).
 */
withDefaults(
  defineProps<{
    title: string
    /** Hide the title from sight (screen readers still get it) when the switch shows where you are. */
    titleHidden?: boolean
    /** The main ordering screen: on a phone, the only one whose bar shows the logo. */
    home?: boolean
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
</script>

<template>
  <div class="min-h-dvh bg-ground text-ink">
    <!-- Paints the brand colour under the status bar of an installed app while the list scrolls. -->
    <div class="fixed inset-x-0 top-0 z-30 h-[env(safe-area-inset-top,0px)] bg-bar" aria-hidden="true" />
    <TopBar :title="title" :title-hidden="titleHidden" :home="home" :back="back" :back-label="backLabel" />

    <p
      v-if="!online"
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

    <div
      class="mx-auto max-w-6xl lg:px-6 lg:pt-4"
      :class="
        actionLabel
          ? 'pb-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8 lg:pb-12'
          : 'pb-12'
      "
    >
      <main class="min-w-0">
        <slot />
      </main>
      <aside v-if="actionLabel" class="hidden lg:block">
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
