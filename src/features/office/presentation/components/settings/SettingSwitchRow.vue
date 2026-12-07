<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import ToggleSwitch from '@/shared/ToggleSwitch.vue'

/**
 * One business setting turned on or off, with what happened under it: why it did not save, or
 * Saved. Every switch on a settings page is this row.
 */
defineProps<{ label: string; hint?: string; on: boolean; saved?: boolean; error?: string }>()
const emit = defineEmits<{ flip: [] }>()
const { t } = useI18n()
</script>

<template>
  <div class="px-1 py-1">
    <ToggleSwitch :label="label" :hint="hint" :on="on" @flip="emit('flip')" />
    <p v-if="error" class="flex items-center gap-1.5 px-3 pb-3 text-sm font-semibold text-problem" role="alert">
      <AppIcon name="alert" :size="16" />{{ error }}
    </p>
    <p v-else-if="saved" class="ui-motion-enter flex items-center gap-1.5 px-3 pb-3 text-sm text-ok" role="status">
      <AppIcon name="check" :size="16" />{{ t('businessSettings.saved') }}
    </p>
  </div>
</template>
