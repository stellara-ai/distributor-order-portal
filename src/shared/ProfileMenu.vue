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
import ProfileMenuBody from './ProfileMenuBody.vue'
import SideDrawer from './SideDrawer.vue'
import { useDesk } from './useDesk'

/**
 * The person signed in, at the end of the bar: their initials, opening a menu with the business
 * they work for (its icon, else its initials in its color, and its name), who they are, the
 * settings and the way out. The menu hangs under the initials on a desk, and slides in from
 * the side on a phone and an upright tablet (the shared drawer, dragged back to close), as the
 * order does. What the slot holds is added to the settings.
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
const drawer = useTemplateRef('drawer')
const settings = useTemplateRef('settings')
const isOpen = ref(false)
const place = ref<Record<string, string>>({})

function open() {
  const box = desk.value ? button.value?.getBoundingClientRect() : undefined
  place.value = {}
  if (box) place.value = { top: `${box.bottom + 6}px`, right: `${Math.max(8, document.documentElement.clientWidth - box.right)}px` }
  if (desk.value) menu.value?.showModal()
  else drawer.value?.open()
  isOpen.value = true
}

function close() {
  menu.value?.close()
  drawer.value?.close()
}

function openSettings() {
  close()
  settings.value?.open()
}

// Installing the app: the browser's own box where it has one, else the iPhone steps.
const installing = useInstall()
const installHelp = useTemplateRef('installHelp')
async function install() {
  close()
  if (!(await installing.install())) installHelp.value?.open()
}
</script>

<template>
  <button
    ref="button"
    v-bind="$attrs"
    type="button"
    class="pressable flex size-11 shrink-0 items-center justify-center rounded-full ui-bar-button"
    :aria-label="t('profile.open', { name: shown.name || shown.email })"
    :data-word="t('barWords.account')"
    aria-haspopup="dialog"
    :aria-expanded="isOpen"
    @click="open"
  >
    <span
      class="flex size-[30px] items-center justify-center rounded-full border border-on-bar/30 text-[11px] leading-none font-semibold text-on-person hc:border-2 hc:border-on-bar"
      :style="{ backgroundColor: personColor(shown) }"
      aria-hidden="true"
    >
      {{ initials(shown) }}
    </span>
  </button>
  <dialog
    v-if="desk"
    ref="menu"
    class="ui-menu-dropdown fixed bottom-auto left-auto m-0 max-h-[80dvh] w-72 overflow-y-auto overscroll-contain rounded-lg border border-line bg-ground p-0 text-ink shadow-float backdrop:bg-transparent"
    :style="place"
    :aria-label="t('profile.title')"
    @click.self="menu?.close()"
    @close="isOpen = false"
  >
    <ProfileMenuBody :person="shown" :business="business" :account="account" :installable="installing.available.value" @install="install" @settings="openSettings" @close="close">
      <template #links="{ close: shut }"><slot name="links" :close="shut" /></template>
    </ProfileMenuBody>
  </dialog>
  <SideDrawer v-else ref="drawer" class="overflow-y-auto overscroll-contain bg-ground" :title="t('profile.title')" @close="isOpen = false">
    <header class="flex items-center justify-between border-b border-line px-4 pt-[calc(0.5rem+env(safe-area-inset-top,0px))] pb-2">
      <h2 class="text-lg font-bold">{{ t('profile.title') }}</h2>
      <button type="button" data-vaul-no-drag class="pressable -mr-2 flex size-11 items-center justify-center rounded-lg active:bg-well" :aria-label="t('order.close')" @click="close">
        <AppIcon name="close" />
      </button>
    </header>
    <ProfileMenuBody :person="shown" :business="business" :account="account" :installable="installing.available.value" @install="install" @settings="openSettings" @close="close">
      <template #links="{ close: shut }"><slot name="links" :close="shut" /></template>
    </ProfileMenuBody>
  </SideDrawer>
  <InstallHelp ref="installHelp" />
  <SettingsDialog ref="settings" :show-start-view="showStartView">
    <template #default="{ close }">
      <slot :close="close" />
    </template>
  </SettingsDialog>
</template>
