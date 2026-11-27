<script setup lang="ts">
/** A small turning ring in the text's color. A still ring when the device asks for reduced motion. Hidden from screen readers. */
const { size = 18 } = defineProps<{ size?: number }>()
</script>

<template>
  <span
    class="inline-block shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none"
    :style="{ width: `${size}px`, height: `${size}px` }"
    aria-hidden="true"
  />
</template>
