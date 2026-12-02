<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import * as z from 'zod'

import AppIcon from './AppIcon.vue'
import { readStored, writeStored } from './deviceStorage'
import { homeScreenName, useInstall } from './install'
import InstallHelp from './InstallHelp.vue'

/**
 * Helps a link land in the installed app. An iPhone or iPad always opens links in the browser, and
 * its browser cannot tell whether the app is installed (the two keep separate storage), so there it
 * says how to open the app from the home screen, or add it. Where the browser offers its own install
 * box (Chrome, Edge, Android), it offers to install. Never inside the installed app. Closed, it stays
 * away on this device for 30 days. In the person's language, with the business's own app name.
 */
const KEY = 'install-banner-closed'
const QUIET_MS = 30 * 86_400_000

const { t } = useI18n()
const install = useInstall()
const help = useTemplateRef('help')
const closedAt = ref(readStored(KEY, z.number()))
const quiet = computed(() => closedAt.value !== undefined && Date.now() - closedAt.value < QUIET_MS)

const kind = computed<'open' | 'offer' | undefined>(() => {
  if (install.installed.value || quiet.value) return undefined
  if (install.apple) return 'open'
  return install.offered.value ? 'offer' : undefined
})
const text = computed(() => {
  const name = homeScreenName.value
  if (kind.value === 'open') return name ? t('install.openInApp', { name }) : t('install.openInAppPlain')
  return name ? t('install.offer', { name }) : t('install.offerPlain')
})

function close() {
  closedAt.value = Date.now()
  writeStored(KEY, closedAt.value)
}
async function act() {
  if (kind.value === 'open' || !(await install.install())) help.value?.open()
}
</script>

<template>
  <Teleport defer to="#notice-host">
    <Transition name="ui-notice">
      <div v-if="kind" class="pointer-events-auto flex items-start gap-2 rounded-lg bg-ink py-1.5 pr-1.5 pl-4 text-ground shadow-float" role="status">
        <div class="min-w-0 flex-1 pt-2">
          <p class="text-sm font-semibold [overflow-wrap:anywhere]">{{ text }}</p>
          <button type="button" class="pressable -ml-3 min-h-11 rounded-lg px-3 text-sm font-bold underline underline-offset-4 hover:bg-ground/10 active:bg-ground/15" @click="act">
            {{ kind === 'open' ? t('install.addIt') : t('install.installButton') }}
          </button>
        </div>
        <button type="button" class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-ground/10 active:bg-ground/15" :aria-label="t('order.close')" @click="close">
          <AppIcon name="close" :size="20" />
        </button>
      </div>
    </Transition>
  </Teleport>
  <InstallHelp ref="help" />
</template>
