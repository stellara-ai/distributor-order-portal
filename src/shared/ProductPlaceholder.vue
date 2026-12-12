<script setup lang="ts">
import ProduceCrate from './ProduceCrate.vue'

/**
 * What stands where a product has no photo, or its photo fails (owner, 2026-12-12): a quiet ground with a breath of the
 * business's color and one small drawing in the middle, the same for every product, so a list of them still looks
 * meant. It fills the frame it is given (the frame keeps its own size and corners) and never moves under the mouse.
 * The drawing is a slot: ProduceCrate by default, so a category's own artwork can stand in without changing this.
 * Decorative: the product's name beside it says what it is.
 */
const { scale = 'card' } = defineProps<{ /** A small thumbnail draws it larger, to stay recognizable. */ scale?: 'thumb' | 'card' }>()
</script>

<template>
  <span class="ui-placeholder relative block size-full" aria-hidden="true">
    <span class="absolute inset-0 m-auto aspect-square" :class="scale === 'thumb' ? 'h-[66%]' : 'h-[44%]'">
      <slot><ProduceCrate class="size-full" /></slot>
    </span>
  </span>
</template>
