<script setup lang="ts">
import TopBanner from '@/shared/TopBanner.vue'

/**
 * Above an order filled from a favorite, when that favorite already went out (owner, 2026-12-12):
 * today, a warning; earlier this week, information. Said, not asked: sending still takes Review and Send.
 */
defineProps<{ tone: 'warning' | 'info'; text: string }>()
</script>

<template>
  <TopBanner :icon="tone === 'warning' ? 'alert' : 'clock'" :tone="tone" :label="text" class="mt-0!">
    <p>{{ text }}</p>
  </TopBanner>
</template>
