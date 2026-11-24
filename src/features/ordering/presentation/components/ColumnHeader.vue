<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { rowGrid } from './rowGrid'

const { t } = useI18n()
</script>

<template>
  <div
    :class="rowGrid"
    class="sticky top-[env(safe-area-inset-top,0px)] z-10 border-b border-line-strong bg-ground px-4 py-2 text-xs font-bold tracking-wide text-muted uppercase desk:px-3"
  >
    <!-- The narrowest phone at the largest text has no room for this heading beside the others. -->
    <span><span class="@max-[17rem]/app:sr-only">{{ t('order.columns.product') }}</span></span>
    <span class="olist-unit-column">{{ t('order.columns.unit') }}</span>
    <span class="hidden text-right sm:block">{{ t('order.columns.price') }}</span>
    <span class="olist-usual-heading text-right">{{ t('order.columns.usual') }}</span>
    <span class="text-center">{{ t('order.columns.quantity') }}</span>
  </div>
</template>
