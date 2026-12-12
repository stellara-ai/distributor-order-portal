<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * The order being prepared, in the top bar of a screen that has no order bar: how many products it holds, and the way back
 * to it. A crate of groceries while it holds something, the same crate empty when it does not (owner, 2026-12-12).
 */
defineProps<{ to: RouteLocationRaw; count: number; label: string }>()
</script>

<template>
  <RouterLink
    :to="to"
    class="pressable relative flex size-11 shrink-0 items-center justify-center rounded-lg ui-bar-button"
    :aria-label="label"
  >
    <AppIcon :name="count > 0 ? 'crate' : 'crate-empty'" class="-translate-x-0.5 translate-y-0.5" />
    <!-- The ring keeps the badge apart from a bar of the same color; it sits up and out, past the crate's groceries. -->
    <span
      class="tabular absolute -top-0.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-lg bg-brand px-1 text-xs leading-none font-bold text-on-brand ui-bar-badge"
      aria-hidden="true"
      >{{ count }}</span
    >
  </RouterLink>
</template>
