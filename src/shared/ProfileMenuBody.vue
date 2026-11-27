<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { Account } from './account'
import AppIcon from './AppIcon.vue'
import type { BusinessBadge } from './brand'
import { initials, type Person } from './person'
import SignOut from './SignOut.vue'

/**
 * What the person's menu holds, in its dropdown on a desk and its drawer on a phone: the business
 * they work for, who they are, the screens they may open, installing, the settings and the way out.
 */
defineProps<{ person: Person; business?: BusinessBadge; account?: Account; installable: boolean }>()
const emit = defineEmits<{ install: []; settings: []; close: [] }>()
const { t } = useI18n()
</script>

<template>
  <div v-if="business" class="flex items-center gap-3 border-b border-line px-4 py-3">
    <img v-if="business.icon" :src="business.icon" alt="" class="size-9 shrink-0 rounded-lg" />
    <span v-else class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand text-sm font-semibold text-on-brand" aria-hidden="true">
      {{ initials({ name: business.name, email: '' }) }}
    </span>
    <p class="min-w-0 font-semibold [overflow-wrap:anywhere]">{{ business.name }}</p>
  </div>
  <div class="border-b border-line px-4 py-3">
    <p v-if="person.name" class="font-semibold [overflow-wrap:anywhere]">{{ person.name }}</p>
    <p class="text-sm text-muted [overflow-wrap:anywhere]">{{ person.email }}</p>
  </div>
  <div class="p-2">
    <!-- Other screens the person may open, such as the office's or the driver's. -->
    <slot name="links" :close="() => emit('close')" />
    <button v-if="installable" type="button" class="pressable flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left active:bg-tap" @click="emit('install')">
      <AppIcon name="download" :size="20" />
      <span>{{ t('install.menu') }}</span>
    </button>
    <button type="button" class="pressable flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left active:bg-tap" @click="emit('settings')">
      <AppIcon name="settings" :size="20" />
      <span>{{ t('settings.title') }}</span>
    </button>
    <SignOut v-if="account" :account="account" />
  </div>
</template>
