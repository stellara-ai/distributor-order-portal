<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'

/**
 * A switch of equal parts (two unless told more) with one pill, solid in the main color, that slides
 * to the chosen one. The parts are the caller's own, links or buttons, in the classes of `pillTrack.ts`.
 */
const { slides = true, count = 2, at, second = false, quiet = false } = defineProps<{
  /** Names the parts as a group; left out where what is round it already does. */
  label?: string
  /** Two parts: the second is the chosen one. */
  second?: boolean
  /** How many parts; two unless said. */
  count?: number
  /** The chosen part, from 0, where there are more than two; -1 where none is chosen yet, and the pill waits unseen. */
  at?: number
  /** Off, the pill moves at once: for a key rather than a tap. */
  slides?: boolean
  /**
   * On a desk, a choice under the screen's main one (list or pictures): a grey track and a white pill with an
   * edge, the chosen part in the main color (owner, 2026-12-12). A phone and a tablet keep the solid pill.
   */
  quiet?: boolean
}>()

const pill = useTemplateRef<HTMLElement>('pill')
/** Makes the browser start the next slide from where the pill is now. */
defineExpose({ settle: () => void pill.value?.getBoundingClientRect() })

const chosen = computed(() => at ?? (second ? 1 : 0))
const none = computed(() => chosen.value < 0)
// One part's width: the track less its padding (0.25rem each side) and the gaps between the parts (0.25rem each).
const pillStyle = computed(() => ({
  width: `calc((100% - 0.5rem - ${(count - 1) * 0.25}rem) / ${count})`,
  translate: `calc(${Math.max(0, chosen.value)} * (100% + 0.25rem)) 0`,
}))
</script>

<template>
  <div class="ui-segmented relative grid gap-1 p-1" :class="quiet ? 'desk:rounded-[0.625rem] desk:bg-well desk:p-[3px]' : ''" :style="{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }" :role="label ? 'group' : undefined" :aria-label="label">
    <span
      ref="pill"
      aria-hidden="true"
      class="absolute inset-y-1 left-1 rounded-lg bg-brand"
      :class="[quiet ? 'desk:inset-y-[3px] desk:left-[3px] desk:rounded-[0.4375rem] desk:bg-ground desk:shadow-[0_0_0_1px_var(--color-line-strong)]' : '', slides ? '[transition:translate_320ms_ease-out,opacity_200ms_ease-out]' : '', none ? 'opacity-0' : '']"
      :style="pillStyle"
    />
    <slot />
  </div>
</template>
