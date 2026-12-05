<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { showOnAppIcon } from '@/shared/appBadge'
import AppIcon from '@/shared/AppIcon.vue'
import { useRegion } from '@/shared/region'
import SideDrawer from '@/shared/SideDrawer.vue'
import { useDesk } from '@/shared/useDesk'
import { useLiveNotifications, useMarkRead, useNotificationsQuery, useUnreadCountQuery } from '../../data/queries'
import type { AppNotification } from '../../model'
import NotificationPanel from '../components/NotificationPanel.vue'

/**
 * The bell in every bar, with how many are unread. It opens the person's notifications: under the
 * bell on a desk, from the side on a phone (the shared drawer), as the profile menu does. A new
 * one arrives live; opening one marks it read and goes to its order.
 */
defineOptions({ inheritAttrs: false })
const { t } = useI18n()
const router = useRouter()
const desk = useDesk()

useLiveNotifications()
const unread = useUnreadCountQuery()
// The app's icon shows the same count as the bell.
watch(() => unread.data.value, showOnAppIcon, { immediate: true })
const isOpen = ref(false)
const list = useNotificationsQuery(isOpen)
const { region, retry } = useRegion(list)
const marking = useMarkRead()

const count = computed(() => unread.data.value ?? 0)
const panel = computed(() => ({
  notifications: list.data.value ?? [],
  region: region.value,
  anyUnread: list.data.value?.some((notification) => !notification.read) ?? count.value > 0,
  marking: marking.isPending.value,
  markFailed: marking.isError.value,
}))

const button = useTemplateRef('button')
const menu = useTemplateRef<HTMLDialogElement>('menu')
const drawer = useTemplateRef('drawer')
const place = ref<Record<string, string>>({})

function open() {
  const box = desk.value ? button.value?.getBoundingClientRect() : undefined
  place.value = box ? { top: `${box.bottom + 6}px`, right: `${Math.max(8, document.documentElement.clientWidth - box.right)}px` } : {}
  if (desk.value) menu.value?.showModal()
  else drawer.value?.open()
  isOpen.value = true
}

function close() {
  menu.value?.close()
  drawer.value?.close()
}

function go(notification: AppNotification) {
  if (!notification.read) marking.mutate([notification.id])
  close()
  if (notification.to) void router.push(notification.to)
}
</script>

<template>
  <button
    ref="button"
    v-bind="$attrs"
    type="button"
    class="pressable relative flex size-11 shrink-0 items-center justify-center rounded-lg ui-bar-button"
    :aria-label="count > 0 ? t('notifications.openUnread', { count }) : t('notifications.title')"
    :data-word="t('barWords.alerts')"
    aria-haspopup="dialog"
    :aria-expanded="isOpen"
    @click="open"
  >
    <AppIcon name="bell" :size="22" />
    <span
      v-if="count > 0"
      class="tabular absolute top-1 right-0.5 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center ui-bar-badge rounded-full bg-problem px-1 text-[0.6875rem] leading-none font-bold text-on-problem"
      aria-hidden="true"
    >
      {{ count > 9 ? t('notifications.many') : count }}
    </span>
  </button>

  <dialog
    v-if="desk"
    ref="menu"
    class="ui-menu-dropdown fixed bottom-auto left-auto m-0 max-h-[80dvh] w-96 flex-col open:flex overflow-hidden rounded-lg border border-line bg-ground p-0 text-ink shadow-float backdrop:bg-transparent"
    :style="place"
    :aria-label="t('notifications.title')"
    @click.self="menu?.close()"
    @close="isOpen = false"
  >
    <NotificationPanel v-bind="panel" desk @open="go" @mark-all="marking.mutate('all')" @retry="retry" @close="close" />
  </dialog>
  <SideDrawer v-else ref="drawer" class="bg-ground" :title="t('notifications.title')" @close="isOpen = false">
    <NotificationPanel v-bind="panel" :desk="false" @open="go" @mark-all="marking.mutate('all')" @retry="retry" @close="close" />
  </SideDrawer>
</template>
