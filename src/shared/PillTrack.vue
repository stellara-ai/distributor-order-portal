<script setup lang="ts">
import { useTemplateRef } from 'vue'

/**
 * A switch of two equal halves with one pill that slides to the chosen one. The halves
 * are the caller's own, links or buttons, in the classes of `pillTrack.ts`.
 */
const { slides = true } = defineProps<{
  /** Names the two as a group; left out where what is round it already does. */
  label?: string
  /** The second half is the chosen one. */
  second: boolean
  /** Off, the pill moves at once: for a key rather than a tap. */
  slides?: boolean
}>()

const pill = useTemplateRef<HTMLElement>('pill')
/** Makes the browser start the next slide from where the pill is now. */
defineExpose({ settle: () => void pill.value?.getBoundingClientRect() })
</script>

<template>
  <div class="ui-segmented relative grid grid-cols-2 gap-1 rounded-lg p-1" :role="label ? 'group' : undefined" :aria-label="label">
    <!-- Half the track less its padding and the gap, moved by its own width and the gap. -->
    <span
      ref="pill"
      aria-hidden="true"
      class="absolute inset-y-1 left-1 w-[calc(50%-0.375rem)] rounded-lg bg-secondary shadow-chosen"
      :class="[second ? 'translate-x-[calc(100%+0.25rem)]' : 'translate-x-0', slides ? '[transition:translate_320ms_ease-out]' : '']"
    />
    <slot />
  </div>
</template>
