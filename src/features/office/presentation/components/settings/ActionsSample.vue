<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { ActionShape } from '@core/surfaces'
import AppIcon, { type IconName } from '@/shared/AppIcon.vue'

/**
 * The Action Center as the business has it, over a piece of a screen: its tint, glass and shape, from
 * the same styles as the real one, so a choice tried shows here at once.
 */
defineProps<{ shape: ActionShape }>()
const { t } = useI18n()
const tools: { icon: IconName; off?: boolean }[] = [{ icon: 'printer' }, { icon: 'signature', off: true }, { icon: 'phone' }, { icon: 'mail' }]
</script>

<template>
  <div class="relative h-56 overflow-hidden rounded-lg border border-line bg-ground" aria-hidden="true">
    <div class="space-y-2 p-3">
      <div v-for="row in 4" :key="row" class="flex items-center gap-2.5 rounded-md bg-chosen p-1.5">
        <span class="size-6 shrink-0 rounded bg-well" />
        <span class="h-2 w-24 rounded-full bg-ink" />
        <span class="ml-auto h-2 w-8 rounded-full bg-brand" />
      </div>
    </div>
    <div class="absolute inset-0 bg-scrim" />
    <div class="ui-actions-sample absolute text-ink shadow-float" data-surface="actions" :class="shape === 'floating' ? 'inset-x-1.5 bottom-1.5 rounded-[28px]' : 'inset-x-0 bottom-0 rounded-t-[22px]'">
      <div class="mx-auto mt-1.5 h-1 w-8 rounded-full bg-tap" />
      <p class="px-4 pt-2 text-sm font-bold">{{ t('businessSettings.brand.actionsSample') }}</p>
      <div class="grid grid-cols-4 gap-2 px-3 pt-3">
        <span v-for="tool in tools" :key="tool.icon" class="mx-auto flex size-10 items-center justify-center rounded-full" :class="tool.off ? 'bg-(--action-off-fill) text-(--action-off-ink)' : 'ui-action-disc'">
          <AppIcon :name="tool.icon" :size="18" />
        </span>
      </div>
      <div class="m-3 flex h-9 items-center gap-2 rounded-xl bg-(--danger-fill) px-3 text-(--danger-ink)">
        <AppIcon name="circle-x" :size="16" />
        <span class="h-2 w-20 rounded-full bg-current opacity-80" />
      </div>
    </div>
  </div>
</template>
