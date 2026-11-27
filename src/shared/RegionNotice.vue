<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from './AppIcon.vue'
import type { Region } from './region'

/** Over data a refresh could not bring up to date: it says so, with Try again. Nothing otherwise. */
defineProps<{ region: Region }>()
const emit = defineEmits<{ retry: [] }>()
const { t } = useI18n()
</script>

<template>
  <div v-if="region.state === 'stale'" class="flex items-center gap-2 rounded-lg bg-waiting-tint px-3 py-1.5 text-sm text-waiting" role="status">
    <AppIcon name="alert" :size="18" class="shrink-0" />
    <span class="min-w-0 flex-1">{{ t('common.couldNotRefresh') }}</span>
    <button type="button" class="pressable -my-1 min-h-11 shrink-0 rounded-lg px-2 font-semibold underline underline-offset-4 active:bg-tap" @click="emit('retry')">
      {{ t('common.retry') }}
    </button>
  </div>
</template>
