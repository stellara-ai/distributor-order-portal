<script setup lang="ts">
/**
 * Grey shapes where data will be, in the layout it will have: list rows, cards, a detail, or a
 * form's rows. Hidden from screen readers; the region around it says "Loading…". Still when the
 * device asks for reduced motion.
 */
const { shape = 'rows', count = 6 } = defineProps<{ shape?: 'rows' | 'cards' | 'detail' | 'form'; count?: number }>()
const pulse = 'animate-pulse rounded-lg bg-well motion-reduce:animate-none'
</script>

<template>
  <ul v-if="shape === 'rows'" aria-hidden="true">
    <li v-for="row in count" :key="row" class="flex min-h-15 items-center gap-3 border-b border-line px-4 desk:px-3">
      <span class="h-4 flex-1" :class="pulse" />
      <span class="h-11 w-36" :class="pulse" />
    </li>
  </ul>
  <ul v-else-if="shape === 'cards'" class="space-y-3" aria-hidden="true">
    <li v-for="card in count" :key="card" class="ui-card space-y-2.5 rounded-lg p-4">
      <span class="block h-5 w-2/3" :class="pulse" />
      <span class="block h-4 w-1/2" :class="pulse" />
    </li>
  </ul>
  <div v-else-if="shape === 'detail'" class="ui-card space-y-3 rounded-lg p-5" aria-hidden="true">
    <span class="block h-7 w-1/2" :class="pulse" />
    <span class="block h-4 w-1/3" :class="pulse" />
    <span v-for="line in count" :key="line" class="block h-11" :class="pulse" />
  </div>
  <div v-else class="divide-y divide-line" aria-hidden="true">
    <div v-for="row in count" :key="row" class="flex items-center gap-6 px-4 py-4">
      <span class="h-4 w-40" :class="pulse" />
      <span class="h-11 flex-1" :class="pulse" />
    </div>
  </div>
</template>
