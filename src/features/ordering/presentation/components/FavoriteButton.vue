<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/** Keeps the order in hand as a favorite; once kept, it says so until the order changes. */
defineProps<{ saved: boolean; raised?: boolean }>()
const emit = defineEmits<{ save: [] }>()

const { t } = useI18n()
</script>

<template>
  <p v-if="saved" class="flex min-h-11 items-center justify-center gap-2 font-semibold text-ok" role="status">
    <AppIcon name="check" :size="20" />
    <span>{{ t('favorites.saved') }}</span>
  </p>
  <button
    v-else
    type="button"
    class="pressable flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 font-semibold text-brand-text active:bg-brand-tint"
    :class="raised ? 'raised min-h-12 border border-brand-edge bg-chosen' : ''"
    @click="emit('save')"
  >
    <AppIcon name="star" :size="20" />
    <span>{{ t('favorites.saveCurrent') }}</span>
  </button>
</template>
