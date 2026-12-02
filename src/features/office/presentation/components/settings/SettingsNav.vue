<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import type { SectionId } from '@core/settings'
import AppIcon from '@/shared/AppIcon.vue'
import { vListKeys } from '@/shared/listKeys'

/** The business's settings, one row per section: its name, how it stands in a few words, and "Needed" where setup waits on it. */
defineProps<{ items: { id: SectionId; label: string; summary: string; needed: boolean }[]; current?: SectionId }>()
const { t } = useI18n()
</script>

<template>
  <nav :aria-label="t('businessSettings.title')">
    <ul v-list-keys="{ follow: current !== undefined }" class="ui-card divide-y divide-line overflow-hidden rounded-lg">
      <li v-for="item in items" :key="item.id">
        <RouterLink
          :to="{ name: 'office-settings-section', params: { section: item.id } }"
          class="pressable flex min-h-16 items-center gap-3 px-4 py-3 active:bg-tap"
          :class="item.id === current ? 'ui-chosen-card' : 'hover:bg-well'"
          :aria-current="item.id === current ? 'page' : undefined"
        >
          <span class="min-w-0 flex-1">
            <span class="block font-semibold">{{ item.label }}</span>
            <span class="block truncate text-sm text-muted">{{ item.summary }}</span>
          </span>
          <span v-if="item.needed" class="shrink-0 rounded-md bg-waiting-tint px-2 py-0.5 text-sm font-semibold text-waiting">{{ t('businessSettings.needed') }}</span>
          <AppIcon name="chevron-right" :size="20" class="shrink-0 text-muted desk:hidden" />
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
