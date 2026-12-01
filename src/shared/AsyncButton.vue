<script setup lang="ts">
import { computed } from 'vue'

import AppIcon from './AppIcon.vue'
import LoadingSpinner from './LoadingSpinner.vue'
import { useShownAfter } from './useShownAfter'

/**
 * A button for an action that takes a moment. Pressed, it is off at once, so nothing is sent twice.
 * After a quarter second it shows a spinner with its busy words ("Sending…"); an icon-only button
 * shows the spinner alone. Its size never changes: the label, the busy words and the done words
 * share one cell, so the widest sets the width. `done` shows a check with its words, where the
 * screen stays. Its look comes from the classes given, as any button's.
 */
const { busy, disabled = false, iconOnly = false, done = false, type = 'button', label, busyLabel, doneLabel } = defineProps<{
  busy: boolean
  /** The words; or the default slot, for an icon with words. For an icon-only button, read to screen readers. */
  label?: string
  /** Said while busy, as "Sending…". Without it, the label stays beside the spinner. */
  busyLabel?: string
  disabled?: boolean
  iconOnly?: boolean
  done?: boolean
  doneLabel?: string
  type?: 'button' | 'submit'
}>()

const showsBusy = useShownAfter(() => busy)
const working = computed(() => busy || showsBusy.value)
const state = computed(() => (showsBusy.value ? 'busy' : done ? 'done' : 'idle'))
const spoken = computed(() => (iconOnly ? (state.value === 'busy' ? (busyLabel ?? label) : label) : undefined))
</script>

<template>
  <button :type="type" :disabled="disabled || working" :aria-busy="working || undefined" :aria-label="spoken">
    <!-- Never wider than the button, so a long line inside it can end in "…" instead of spilling out. -->
    <span class="grid max-w-full min-w-0 grid-cols-[minmax(0,auto)]">
      <span class="col-start-1 row-start-1 inline-flex min-w-0 items-center justify-center gap-2" :class="state === 'idle' ? '' : 'invisible'">
        <slot>{{ label }}</slot>
      </span>
      <span class="col-start-1 row-start-1 inline-flex items-center justify-center gap-2" :class="state === 'busy' ? '' : 'invisible'">
        <LoadingSpinner />
        <span v-if="!iconOnly">{{ busyLabel ?? label }}</span>
      </span>
      <span v-if="doneLabel" class="col-start-1 row-start-1 inline-flex items-center justify-center gap-2" :class="state === 'done' ? '' : 'invisible'">
        <AppIcon name="check" :size="18" />
        <span v-if="!iconOnly">{{ doneLabel }}</span>
      </span>
    </span>
  </button>
</template>
