<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import type { FavoriteChoice } from '../../model'

/**
 * Keeps the order in hand as a favorite, or, filled from one and changed since, updates that one;
 * once done, it says so until the order changes again.
 */
defineProps<{ state: FavoriteChoice; raised?: boolean }>()
const emit = defineEmits<{ save: [] }>()

const { t } = useI18n()
</script>

<template>
  <p v-if="state === 'saved' || state === 'updated'" class="flex min-h-11 items-center justify-center gap-2 font-semibold text-ok" role="status">
    <AppIcon name="check" :size="20" />
    <span>{{ state === 'saved' ? t('favorites.saved') : t('favorites.updated') }}</span>
  </p>
  <div v-else class="flex flex-col items-stretch gap-1">
    <button
      type="button"
      class="pressable flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 font-semibold text-brand-text active:bg-brand-tint"
      :class="raised ? 'raised min-h-12 border border-brand-edge bg-chosen' : ''"
      @click="emit('save')"
    >
      <AppIcon name="bookmark-plus" :size="20" />
      <span>{{ state === 'can' ? t('favorites.saveCurrent') : t('favorites.update') }}</span>
    </button>
    <p v-if="state === 'updateFailed'" class="text-center text-sm font-semibold text-problem" role="alert">{{ t('favorites.failed') }}</p>
  </div>
</template>
