<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import ListStatus from '../components/ListStatus.vue'
import ViewSwitch from '../components/ViewSwitch.vue'
import FavoritesArea from './FavoritesArea.vue'
import OrderLayout from './OrderLayout.vue'
import { useFavorites } from './useFavorites'
import { useOrder } from './useOrder'
import { useReload } from './useReload'

/**
 * The Favorites tab (owner, 2026-12-11): the location's saved orders, those ready to send first. A
 * business that turned favorites off has no tab, so the address leads to Products.
 */
const { t } = useI18n()
const router = useRouter()
const order = useOrder()
const favorites = useFavorites(order)
const retry = useReload()

/** Until the location's favorites have come once: the location may still be choosing, so nothing says "none" too early. */
const loading = computed(() => favorites.query.data.value === undefined && !favorites.query.isError.value)
const failed = computed(() => favorites.query.isError.value && favorites.favorites.value.length === 0)
const none = computed(() => !loading.value && !failed.value && favorites.favorites.value.length === 0)

watch(
  () => order.session.data.value,
  (session) => {
    if (session && !session.features.favorites) router.replace({ name: 'order-usual' })
  },
  { immediate: true },
)
</script>

<template>
  <OrderLayout
    :title="t('favorites.heading')"
    title-hidden
    :action-label="t('order.review')"
    :action-disabled="order.isEmpty.value"
    @action="router.push({ name: 'order-review' })"
  >
    <div class="px-4 py-3 max-sm:py-2 desk:px-0 desk:pt-0">
      <ViewSwitch current="favorites" :ready="favorites.ready.value.length" class="min-w-0 md:max-w-md" />
    </div>
    <ListStatus v-if="loading || failed" :failed="failed" @retry="retry" />
    <template v-else>
      <FavoritesArea />
      <p v-if="none" class="px-4 pt-5 text-muted desk:px-0">{{ t('favorites.none') }}</p>
    </template>
  </OrderLayout>
</template>
