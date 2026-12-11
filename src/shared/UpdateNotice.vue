<script setup lang="ts">
import { useRegisterSW } from 'virtual:pwa-register/vue'
import { useI18n } from 'vue-i18n'

import { checkForUpdate } from './api/appVersion'
import { outOfDate } from './appRelease'
import { useAppUpdate } from './appUpdate'
import AppIcon from './AppIcon.vue'

/**
 * Keeps the app on the newest version. A new one found before the person is at work (when it starts,
 * or comes back after a while) takes over at once; found while they are at work, it waits for "A new
 * version is ready · Reload", so a reload never lands in the middle of their work. A copy the server no
 * longer works with says so and cannot be closed: it saves nothing until reloaded.
 */
const { t } = useI18n()
let check = async () => {}
let registered: ServiceWorkerRegistration | undefined
const { needRefresh, updateServiceWorker } = useRegisterSW({
  onRegisteredSW(swUrl, registration) {
    registered = registration
    check = () => checkForUpdate(swUrl, registration)
  },
})

/**
 * Hands over to the waiting version, which reloads the page once it has taken control. The version
 * waiting now is asked, not only the one first noticed: after several releases in a row that one may be
 * gone, and nothing would ever take control (owner, 2026-12-12: Reload did nothing). Whatever happens,
 * the page reloads a moment later.
 */
function apply() {
  registered?.waiting?.postMessage({ type: 'SKIP_WAITING' })
  void updateServiceWorker(true)
  setTimeout(() => window.location.reload(), 1500)
}
useAppUpdate({ needRefresh, apply, check: () => check() })

function reload() {
  if (needRefresh.value) apply()
  else window.location.reload()
}
</script>

<template>
  <Teleport defer to="#notice-host">
  <Transition name="ui-notice">
    <div
      v-if="needRefresh || outOfDate"
      class="pointer-events-auto flex items-center gap-2 rounded-lg bg-ink py-1.5 pr-1.5 pl-4 text-ground shadow-float"
      role="status"
    >
      <span class="min-w-0 flex-1 font-semibold">{{ outOfDate ? t('install.outOfDate') : t('install.updated') }}</span>
      <button type="button" class="pressable min-h-11 shrink-0 rounded-lg px-3 font-bold underline underline-offset-4 hover:bg-ground/10 active:bg-ground/15" @click="reload">
        {{ t('install.reload') }}
      </button>
      <button v-if="!outOfDate" type="button" class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-ground/10 active:bg-ground/15" :aria-label="t('order.close')" @click="needRefresh = false">
        <AppIcon name="close" :size="20" />
      </button>
    </div>
  </Transition>
  </Teleport>
</template>
