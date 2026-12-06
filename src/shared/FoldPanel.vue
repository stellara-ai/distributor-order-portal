<script setup lang="ts">
import { ref, useTemplateRef, watch } from 'vue'

/**
 * What opens in place under its heading (owner, 2026-12-06): it slides open to its height and closed
 * again, fading as it goes, never jumping. Every section that folds goes through this one piece and
 * its `ui-fold` rule in main.css. What is inside is drawn the first time it opens and kept, so it can
 * slide closed; while closed it cannot be reached. Once open and still, nothing inside is clipped,
 * so a card's shadow or a focus ring shows whole. At once when the device asks for reduced motion.
 */
const props = defineProps<{ open: boolean }>()
const content = useTemplateRef<HTMLElement>('content')
const drawn = ref(props.open)
const settled = ref(props.open)

const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
watch(
  () => props.open,
  (open) => {
    if (open) drawn.value = true
    settled.value = !open ? false : still()
  },
)
function ended(event: TransitionEvent) {
  if (event.target === event.currentTarget && event.propertyName === 'grid-template-rows') settled.value = props.open
}

defineExpose({ content })
</script>

<template>
  <div class="ui-fold" :data-open="open || undefined" :data-settled="(open && settled) || undefined" :inert="!open" @transitionend="ended">
    <div ref="content">
      <slot v-if="drawn" />
    </div>
  </div>
</template>
