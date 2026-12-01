<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/** The location being ordered for: a button that opens the choice when there is more than one. */
defineProps<{ name: string; canSwitch: boolean }>()
const emit = defineEmits<{ open: [] }>()

const { t } = useI18n()
</script>

<template>
  <button
    v-if="canSwitch"
    type="button"
    class="pressable flex min-h-11 min-w-0 items-center gap-1 rounded-lg px-2 text-left active:bg-bar-press"
    :aria-label="t('order.location.switch', { location: name })"
    @click="emit('open')"
  >
    <span class="truncate text-sm font-semibold">{{ name }}</span>
    <AppIcon name="chevron-down" :size="18" class="shrink-0" />
  </button>
  <!-- The name in its own span: "truncate" on the flex box itself cuts it off with no "…". -->
  <p v-else class="flex min-h-11 min-w-0 items-center px-2 text-sm font-semibold">
    <span class="truncate">{{ name }}</span>
  </p>
</template>
