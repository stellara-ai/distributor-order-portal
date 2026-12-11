<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import BannerAction from '@/shared/BannerAction.vue'
import TopBanner from '@/shared/TopBanner.vue'

/**
 * A favorite ready to send today, above the list: check and send it, set it aside for the day, or
 * open it. One at a time; how many more are ready is said under it.
 */
defineProps<{ name: string; more: number; locked: boolean }>()
const emit = defineEmits<{ use: []; skip: []; open: [] }>()

const { t } = useI18n()
</script>

<template>
  <TopBanner icon="bookmark-plus" :label="t('favorites.ready')">
    <p class="font-semibold">{{ t('favorites.readyBanner', { name }) }}</p>
    <p v-if="more > 0" class="text-sm text-muted">{{ t('favorites.readyMore', more) }}</p>
    <template #actions>
      <BannerAction kind="edit" :label="t('favorites.openIt')" @press="emit('open')" />
      <BannerAction kind="no" :label="t('favorites.notToday')" @press="emit('skip')" />
      <BannerAction kind="yes" :label="t('favorites.checkAndSend')" :disabled="locked" @press="emit('use')" />
    </template>
  </TopBanner>
</template>
