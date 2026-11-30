<script setup lang="ts">
/**
 * What the bottom bar holds for the page on screen, while pages are swiped: grey shapes where the
 * total and the main button are as soon as the pages move, and, once the next page comes to rest,
 * its own total and buttons fading in. The bar keeps its height while they move, so nothing jumps,
 * and nothing in it can be pressed for the page being left. No fade under reduced motion.
 */
defineProps<{ moving: boolean }>()
const pulse = 'animate-pulse rounded-lg bg-well motion-reduce:animate-none'
</script>

<template>
  <div class="relative">
    <div :class="moving ? 'opacity-0' : 'motion-safe:transition-opacity motion-safe:duration-300 motion-safe:ease-(--ease-out-premium)'" :inert="moving">
      <slot />
    </div>
    <div v-if="moving" class="absolute inset-0 flex flex-col" aria-hidden="true">
      <div class="mb-2 flex h-7.5 shrink-0 items-center justify-between gap-3">
        <span class="h-4 w-20" :class="pulse" />
        <span class="h-7 w-32" :class="pulse" />
      </div>
      <span class="block min-h-0 flex-1" :class="pulse" />
    </div>
  </div>
</template>
