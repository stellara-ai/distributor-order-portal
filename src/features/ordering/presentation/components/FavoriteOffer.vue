<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import BannerAction from '@/shared/BannerAction.vue'
import TopBanner from '@/shared/TopBanner.vue'

/**
 * Offered once the location has sent much the same order again and again: keep it as a favorite, to use
 * again in one tap. It names the order's first products, so the person knows which order is meant.
 */
defineProps<{ times: number; names: string[]; more: number; saving: boolean }>()
const emit = defineEmits<{ accept: []; close: [] }>()

const { t } = useI18n()
</script>

<template>
  <TopBanner icon="bookmark-plus" :label="t('favorites.suggestTitle')">
    <p>{{ t('favorites.suggest', { times }) }}</p>
    <p class="text-sm text-muted">{{ more > 0 ? t('favorites.suggestProductsMore', { names: names.join(', '), more }) : names.join(', ') }}</p>
    <template #actions>
      <BannerAction kind="no" :label="t('favorites.offerNo')" @press="emit('close')" />
      <BannerAction kind="yes" :label="t('favorites.suggestYes')" :busy="saving" @press="emit('accept')" />
    </template>
  </TopBanner>
</template>
