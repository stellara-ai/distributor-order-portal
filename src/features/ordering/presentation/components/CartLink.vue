<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import AppIcon from '@/shared/AppIcon.vue'

/** The order being prepared, in the top bar of a screen that has no order bar: how many products it holds, and the way back to it. */
defineProps<{ to: RouteLocationRaw; count: number; label: string }>()
</script>

<template>
  <RouterLink
    :to="to"
    class="pressable relative flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press"
    :aria-label="label"
  >
    <AppIcon name="cart" />
    <!-- The ring keeps the badge apart from a bar of the same colour. -->
    <span
      class="tabular absolute top-1 right-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-xs leading-none font-bold text-on-brand ring-1 ring-on-bar"
      aria-hidden="true"
      >{{ count }}</span
    >
  </RouterLink>
</template>
