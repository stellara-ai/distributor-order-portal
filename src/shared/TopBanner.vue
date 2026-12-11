<script setup lang="ts">
import AppIcon, { type IconName } from './AppIcon.vue'

/**
 * A notice (owner, 2026-12-12), in one of four tones that are the same for every business and apart
 * from its own colors: info (blue), success (green), warning (amber), error (red). A soft tint with
 * a faint edge of its tone, its icon in a filled circle of that tone, what it says (never bold: the
 * strip already stands out; owner, 2026-12-12), and at its end only round icon actions (`BannerAction`). Two places, one look:
 * - `screen` (the default): about this screen, at the top of its content, above what it concerns;
 *   edge to edge on a phone, rounded wider.
 * - `app`: about the whole app (view only, offline), full width under the top bar, pinned there.
 * It slides in once when it appears, not under reduced motion.
 */
const { icon, tone = 'info', place = 'screen', label } = defineProps<{
  icon: IconName
  tone?: 'info' | 'success' | 'warning' | 'error'
  place?: 'screen' | 'app'
  /** What the notice is about, for screen readers. */
  label: string
}>()

const tones = {
  info: { strip: 'bg-new-tint border-new/25', dot: 'bg-new' },
  success: { strip: 'bg-ok-tint border-ok/25', dot: 'bg-ok' },
  warning: { strip: 'bg-waiting-tint border-waiting/25', dot: 'bg-waiting' },
  error: { strip: 'bg-problem-tint border-problem/25', dot: 'bg-problem' },
} as const
</script>

<template>
  <section
    class="ui-banner-in flex items-center gap-3 py-1.5 pr-1.5 pl-3 text-ink"
    :class="[
      tones[tone].strip,
      place === 'app' ? 'sticky top-(--top-bar-height,0px) z-10 border-b' : 'mt-2 border-y sm:rounded-xl sm:border',
    ]"
    :aria-label="label"
    :role="tone === 'error' ? 'alert' : 'status'"
  >
    <span class="grid size-9 shrink-0 place-items-center rounded-full text-ground" :class="tones[tone].dot" aria-hidden="true">
      <AppIcon :name="icon" :size="18" />
    </span>
    <div class="min-w-0 flex-1 py-1.5 leading-snug [overflow-wrap:anywhere]"><slot /></div>
    <div class="flex shrink-0 items-center gap-1.5"><slot name="actions" /></div>
  </section>
</template>
