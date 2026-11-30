<script setup lang="ts">
import { ref, useId } from 'vue'

import AppIcon from '@/shared/AppIcon.vue'

/** One group of a role's permissions: its name and how many are on, folding away when tapped. */
defineProps<{ title: string; count: string }>()
const open = ref(true)
const id = useId()
</script>

<template>
  <section class="mt-6">
    <h2>
      <button type="button" class="pressable -mx-1 mb-1 flex min-h-11 w-[calc(100%+0.5rem)] items-center gap-2 rounded-lg px-1 text-left active:bg-tap" :aria-expanded="open" :aria-controls="id" @click="open = !open">
        <span class="quiet-label flex-1">{{ title }}</span>
        <span class="text-sm text-muted tabular-nums">{{ count }}</span>
        <AppIcon name="chevron-down" :size="18" class="shrink-0 text-muted transition-transform duration-150 motion-reduce:transition-none" :class="open ? '' : '-rotate-90'" />
      </button>
    </h2>
    <ul v-show="open" :id="id" class="ui-card divide-y divide-line overflow-hidden rounded-lg">
      <slot />
    </ul>
  </section>
</template>
