<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import { useFormat } from '@/shared/format'
import type { AppNotification } from '../../model'

/**
 * The person's notifications, newest first: unread ones in bold with a dot. A notification that
 * leads somewhere is one large row to press, with an arrow on a phone only; empty, it says what will
 * come here.
 */
defineProps<{ notifications: AppNotification[] }>()
const emit = defineEmits<{ open: [notification: AppNotification] }>()
const { t } = useI18n()
const { dateTime } = useFormat()
</script>

<template>
  <div v-if="notifications.length === 0" class="flex min-h-56 flex-col items-center justify-center px-6 py-10 text-center">
    <AppIcon name="bell" :size="32" class="text-muted" />
    <p class="mt-3 font-semibold">{{ t('notifications.empty') }}</p>
    <p class="mt-1 text-sm text-muted">{{ t('notifications.emptyHint') }}</p>
  </div>
  <ul v-else class="divide-y divide-line">
    <li v-for="notification in notifications" :key="notification.id">
      <component
        :is="notification.to ? 'button' : 'div'"
        :type="notification.to ? 'button' : undefined"
        class="flex w-full min-h-16 items-start gap-3 px-4 py-3 text-left"
        :class="notification.to ? 'pressable active:bg-tap hover:bg-well' : ''"
        @click="notification.to && emit('open', notification)"
      >
        <span class="mt-2 size-2 shrink-0 rounded-full" :class="notification.read ? '' : 'bg-brand'" aria-hidden="true" />
        <span class="min-w-0 flex-1">
          <span class="block [overflow-wrap:anywhere]" :class="notification.read ? 'font-normal' : 'font-semibold'">
            <span v-if="!notification.read" class="sr-only">{{ t('notifications.unread') }} </span>{{ notification.title }}
          </span>
          <span v-if="notification.place" class="mt-0.5 flex items-center gap-1 text-sm font-semibold [overflow-wrap:anywhere]">
            <AppIcon name="pin" :size="16" class="shrink-0" />{{ notification.place }}
          </span>
          <span class="mt-0.5 block text-sm whitespace-pre-line text-muted [overflow-wrap:anywhere]">{{ notification.body }}</span>
          <span class="tabular mt-1 block text-xs text-muted">{{ dateTime(notification.createdAt) }}</span>
        </span>
        <!-- On a phone the arrow says the row opens a screen; a desk opens it in place, so it shows none. -->
        <AppIcon v-if="notification.to" name="chevron-right" :size="20" class="mt-1 shrink-0 text-muted desk:hidden" />
      </component>
    </li>
  </ul>
</template>
