<script setup lang="ts">
import { useTemplateRef } from 'vue'

import { useBottomChrome } from './bottomChrome'

/**
 * The one bar at the bottom of a screen that holds its main action, under the thumb: sticky, clear
 * of the phone's home indicator, a notice about the last action just above the buttons, and a
 * place kept for the command (microphone) button. While it is on screen it tells the page how tall
 * it is (`--bottom-chrome`), so notices float just above it. A screen with a bottom toolbar puts it
 * in `below`: the two are one piece at the bottom, the toolbar under the action.
 */
const bar = useTemplateRef('bar')
useBottomChrome(bar)
</script>

<template>
  <div
    ref="bar"
    class="ui-bottom-bar sticky inset-x-0 bottom-0 z-20 border-t border-line shadow-bar"
    :class="$slots.below ? '' : 'pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]'"
  >
    <slot name="notice" />
    <div class="flex items-end gap-2">
      <!-- Kept for the command (microphone) button; empty until there is one. -->
      <slot name="command" />
      <div class="min-w-0 flex-1">
        <slot />
      </div>
    </div>
    <div v-if="$slots.below" class="mt-2.5">
      <slot name="below" />
    </div>
  </div>
</template>
