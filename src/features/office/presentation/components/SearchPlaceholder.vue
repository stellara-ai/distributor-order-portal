<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/** Holds the place of the office's order search, which is not built: it is switched off and cannot be reached. */
const { t } = useI18n()
</script>

<template>
  <div class="relative">
    <AppIcon name="search" :size="18" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
    <input
      type="search"
      disabled
      :placeholder="t('office.search')"
      :aria-label="t('office.search')"
      class="h-11 w-full rounded-lg border border-key-edge bg-key pr-3 pl-9.5 text-base"
    />
  </div>
</template>
