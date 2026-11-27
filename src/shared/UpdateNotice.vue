<script setup lang="ts">
import { useRegisterSW } from 'virtual:pwa-register/vue'
import { useI18n } from 'vue-i18n'

import AppIcon from './AppIcon.vue'

/**
 * "A new version is ready · Reload" once an update has arrived in the background, so nobody keeps
 * using yesterday's screens. Reloading is the person's choice, never in the middle of their work.
 */
const { t } = useI18n()
const { needRefresh, updateServiceWorker } = useRegisterSW()
</script>

<template>
  <Teleport defer to="#notice-host">
  <Transition name="ui-notice">
    <div
      v-if="needRefresh"
      class="pointer-events-auto flex items-center gap-2 rounded-lg bg-ink py-1.5 pr-1.5 pl-4 text-ground shadow-float"
      role="status"
    >
      <span class="min-w-0 flex-1 font-semibold">{{ t('install.updated') }}</span>
      <button type="button" class="pressable min-h-11 shrink-0 rounded-lg px-3 font-bold underline underline-offset-4 hover:bg-ground/10 active:bg-ground/15" @click="updateServiceWorker(true)">
        {{ t('install.reload') }}
      </button>
      <button type="button" class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-ground/10 active:bg-ground/15" :aria-label="t('order.close')" @click="needRefresh = false">
        <AppIcon name="close" :size="20" />
      </button>
    </div>
  </Transition>
  </Teleport>
</template>
