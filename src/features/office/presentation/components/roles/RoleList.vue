<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import { vListKeys } from '@/shared/listKeys'

/** The business's roles, each opening its page; the one open is shown chosen. */
defineProps<{ roles: { id: string; name: string; people: number; builtIn: boolean }[]; chosen?: string }>()
const { t } = useI18n()
</script>

<template>
  <ul v-list-keys class="divide-y divide-line rounded-lg border border-line">
    <li v-for="role in roles" :key="role.id">
      <RouterLink
        :to="{ name: 'office-role', params: { roleId: role.id } }"
        class="pressable flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left active:bg-tap"
        :class="role.id === chosen ? 'ui-chosen' : 'hover:bg-well'"
        :aria-current="role.id === chosen ? 'page' : undefined"
      >
        <span class="min-w-0 flex-1">
          <span class="block font-semibold [overflow-wrap:anywhere]">{{ role.name }}</span>
          <span class="block text-sm text-muted">{{ t('businessSettings.roles.people', { n: role.people }, role.people) }}</span>
        </span>
        <span v-if="role.builtIn" class="shrink-0 rounded-full bg-well px-2 py-0.5 text-xs font-semibold text-muted">{{ t('businessSettings.roles.builtIn') }}</span>
        <AppIcon name="chevron-right" :size="18" class="shrink-0 text-muted" />
      </RouterLink>
    </li>
  </ul>
</template>
