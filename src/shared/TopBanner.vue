<script setup lang="ts">
import AppIcon, { type IconName } from './AppIcon.vue'

/**
 * A notice above a screen's content (owner, 2026-12-12): a tinted strip, not a card, so it never
 * reads as part of the form under it. Its icon, what it says, and at its end only round icon
 * actions (`BannerAction`: yes, no, edit, remove). Edge to edge on a phone, a rounded strip wider.
 */
const { icon, tone = 'brand', label } = defineProps<{
  icon: IconName
  /** brand: an offer or something ready; waiting: something to look at. */
  tone?: 'brand' | 'waiting'
  /** What the notice is about, for screen readers. */
  label: string
}>()
</script>

<template>
  <section
    class="mt-2 flex items-center gap-3 py-1 pr-1.5 pl-4 sm:rounded-lg"
    :class="tone === 'waiting' ? 'bg-waiting-tint text-waiting' : 'bg-brand-tint text-ink'"
    :aria-label="label"
    aria-live="polite"
  >
    <AppIcon :name="icon" :size="20" class="shrink-0" :class="tone === 'waiting' ? '' : 'text-brand-text'" />
    <div class="min-w-0 flex-1 py-2 leading-snug [overflow-wrap:anywhere]"><slot /></div>
    <div class="flex shrink-0 items-center gap-1"><slot name="actions" /></div>
  </section>
</template>
