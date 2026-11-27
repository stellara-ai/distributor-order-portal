<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { type RouteLocationRaw, RouterLink } from 'vue-router'

/** "Set up · 2 of 4": how far setup is, and the next thing to do, one tap away. Gone once setup is done. */
defineProps<{ done: number; total: number; next?: { label: string; to: RouteLocationRaw } }>()
const { t } = useI18n()
</script>

<template>
  <section class="ui-card rounded-lg p-4" :aria-label="t('businessSettings.setup.title')">
    <p class="flex items-baseline justify-between gap-3">
      <span class="font-bold">{{ t('businessSettings.setup.title') }}</span>
      <span class="tabular text-sm text-muted">{{ t('businessSettings.setup.progress', { done, total }) }}</span>
    </p>
    <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-well" aria-hidden="true">
      <div class="h-full origin-left rounded-full bg-brand transition-transform duration-300 ease-(--ease-out-premium)" :style="{ transform: `scaleX(${done / total})` }" />
    </div>
    <RouterLink v-if="next" :to="next.to" class="pressable mt-3 -mx-1 flex min-h-11 items-center rounded-lg px-1 font-semibold text-secondary-text underline-offset-4 hover:underline">
      {{ t('businessSettings.setup.next', { what: next.label }) }}
    </RouterLink>
  </section>
</template>
