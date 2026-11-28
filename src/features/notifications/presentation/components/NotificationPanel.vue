<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import type { Region } from '@/shared/region'
import type { AppNotification } from '../../model'
import NotificationList from './NotificationList.vue'

/** What the bell opens, under it on a desk or from the side on a phone: the heading, Mark all read, the list. */
defineProps<{ notifications: AppNotification[]; region: Region; anyUnread: boolean; marking: boolean; markFailed: boolean; desk: boolean }>()
const emit = defineEmits<{ open: [notification: AppNotification]; markAll: []; retry: []; close: [] }>()
const { t } = useI18n()
</script>

<template>
  <header class="flex shrink-0 items-center gap-2 border-b border-line px-4 pb-2" :class="desk ? 'pt-2' : 'pt-[calc(0.5rem+env(safe-area-inset-top,0px))]'">
    <h2 class="min-w-0 flex-1 text-lg font-bold">{{ t('notifications.title') }}</h2>
    <AsyncButton
      v-if="anyUnread"
      data-vaul-no-drag
      class="pressable min-h-11 rounded-lg px-3 text-sm font-semibold text-secondary-text active:bg-well"
      :busy="marking"
      :label="t('notifications.markAllRead')"
      :busy-label="t('notifications.marking')"
      @click="emit('markAll')"
    />
    <button type="button" data-vaul-no-drag class="pressable -mr-2 flex size-11 items-center justify-center rounded-lg active:bg-well" :aria-label="t('order.close')" @click="emit('close')">
      <AppIcon name="close" />
    </button>
  </header>
  <p v-if="markFailed" class="shrink-0 px-4 pt-2 text-sm text-problem" role="alert">{{ t('notifications.markFailed') }}</p>
  <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom,0px)]">
    <AsyncRegion :region="region" :count="4" @retry="emit('retry')">
      <NotificationList :notifications="notifications" @open="(notification) => emit('open', notification)" />
    </AsyncRegion>
  </div>
</template>
