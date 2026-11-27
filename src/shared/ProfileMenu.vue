<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { useAccount } from './account'
import { useInstall } from './install'
import InstallHelp from './InstallHelp.vue'
import AppIcon from './AppIcon.vue'
import type { BusinessBadge } from './brand'
import { initials, type Person, personColor } from './person'
import SettingsDialog from './SettingsDialog.vue'
import SignOut from './SignOut.vue'
import { useDesk } from './useDesk'

/**
 * The person signed in, at the end of the bar: their initials, opening a menu with the business
 * they work for (its icon, else its initials in its colour, and its name), who they are, the
 * settings and the way out. The menu hangs under the initials on a desk, and
 * slides in from the side on a phone and an upright tablet, as the order does. What the
 * slot holds is added to the settings.
 */
defineOptions({ inheritAttrs: false })
const props = defineProps<{ person?: Person; business?: BusinessBadge; /** Passed to the settings. */ showStartView?: boolean }>()

const { t } = useI18n()
const account = useAccount()
const desk = useDesk()
/** The name arrives with the business's data; the email is known before, and when that fails. */
const shown = computed<Person>(() => props.person ?? { name: '', email: account?.email.value ?? '' })

const button = useTemplateRef('button')
const menu = useTemplateRef<HTMLDialogElement>('menu')
const settings = useTemplateRef('settings')
const isOpen = ref(false)
const place = ref<Record<string, string>>({})

function open() {
  const box = desk.value ? button.value?.getBoundingClientRect() : undefined
  place.value = {}
  if (box) place.value = { top: `${box.bottom + 6}px`, right: `${Math.max(8, document.documentElement.clientWidth - box.right)}px` }
  menu.value?.showModal()
  isOpen.value = true
}

function openSettings() {
  menu.value?.close()
  settings.value?.open()
}

// Installing the app: the browser's own box where it has one, else the iPhone steps.
const installing = useInstall()
const installHelp = useTemplateRef('installHelp')
async function install() {
  menu.value?.close()
  if (!(await installing.install())) installHelp.value?.open()
}
</script>

<template>
  <button
    ref="button"
    v-bind="$attrs"
    type="button"
    class="pressable flex size-11 shrink-0 items-center justify-center rounded-full active:bg-bar-press"
    :aria-label="t('profile.open', { name: shown.name || shown.email })"
    aria-haspopup="dialog"
    :aria-expanded="isOpen"
    @click="open"
  >
    <span
      class="flex size-7 items-center justify-center rounded-full border border-on-bar/30 text-[0.6875rem] leading-none font-semibold text-white hc:border-2 hc:border-on-bar"
      :style="{ backgroundColor: personColor(shown) }"
      aria-hidden="true"
    >
      {{ initials(shown) }}
    </span>
  </button>
  <dialog
    ref="menu"
    class="fixed left-auto m-0 overflow-y-auto overscroll-contain bg-ground p-0 text-ink shadow-float"
    :class="
      desk
        ? 'bottom-auto max-h-[80dvh] w-72 rounded-lg border border-line backdrop:bg-transparent'
        : 'ui-order-drawer inset-y-0 right-0 h-dvh max-h-none w-full max-w-none backdrop:bg-black/45 sm:w-[26rem]'
    "
    :style="place"
    :aria-label="t('profile.title')"
    @click.self="menu?.close()"
    @close="isOpen = false"
  >
    <header v-if="!desk" class="flex items-center justify-between border-b border-line px-4 pt-[calc(0.5rem+env(safe-area-inset-top,0px))] pb-2">
      <h2 class="text-lg font-bold">{{ t('profile.title') }}</h2>
      <button
        type="button"
        class="pressable -mr-2 flex size-11 items-center justify-center rounded-lg active:bg-well"
        :aria-label="t('order.close')"
        @click="menu?.close()"
      >
        <AppIcon name="close" />
      </button>
    </header>
    <div v-if="business" class="flex items-center gap-3 border-b border-line px-4 py-3">
      <img v-if="business.icon" :src="business.icon" alt="" class="size-9 shrink-0 rounded-lg" />
      <span v-else class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand text-sm font-semibold text-on-brand" aria-hidden="true">
        {{ initials({ name: business.name, email: '' }) }}
      </span>
      <p class="min-w-0 font-semibold [overflow-wrap:anywhere]">{{ business.name }}</p>
    </div>
    <div class="border-b border-line px-4 py-3">
      <p v-if="shown.name" class="font-semibold [overflow-wrap:anywhere]">{{ shown.name }}</p>
      <p class="text-sm text-muted [overflow-wrap:anywhere]">{{ shown.email }}</p>
    </div>
    <div class="p-2">
      <!-- Other screens the person may open, such as the office's or the driver's. -->
      <slot name="links" :close="() => menu?.close()" />
      <button v-if="installing.available.value" type="button" class="pressable flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left active:bg-tap" @click="install">
        <AppIcon name="download" :size="20" />
        <span>{{ t('install.menu') }}</span>
      </button>
      <button type="button" class="pressable flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left active:bg-tap" @click="openSettings">
        <AppIcon name="settings" :size="20" />
        <span>{{ t('settings.title') }}</span>
      </button>
      <SignOut v-if="account" :account="account" />
    </div>
  </dialog>
  <InstallHelp ref="installHelp" />
  <SettingsDialog ref="settings" :show-start-view="showStartView">
    <template #default="{ close }">
      <slot :close="close" />
    </template>
  </SettingsDialog>
</template>
