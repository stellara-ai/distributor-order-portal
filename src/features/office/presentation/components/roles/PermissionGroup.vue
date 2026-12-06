<script setup lang="ts">
import { ref, useId, useTemplateRef } from 'vue'

import AppIcon from '@/shared/AppIcon.vue'
import FoldPanel from '@/shared/FoldPanel.vue'
import { revealOpened } from '@/shared/revealOpened'

/** One group of a role's permissions: its name and how many are on, folding away when tapped. */
defineProps<{ title: string; count: string }>()
const open = ref(true)
const id = useId()
const heading = useTemplateRef('heading')
const list = useTemplateRef('list')

function toggle() {
  open.value = !open.value
  if (open.value) void revealOpened(heading.value, () => list.value?.content)
}
</script>

<template>
  <section class="mt-6">
    <h2>
      <button ref="heading" type="button" class="pressable -mx-1 mb-1 flex min-h-11 w-[calc(100%+0.5rem)] items-center gap-2 rounded-lg px-1 text-left active:bg-tap" :aria-expanded="open" :aria-controls="id" @click="toggle">
        <span class="quiet-label flex-1">{{ title }}</span>
        <span class="text-sm text-muted tabular-nums">{{ count }}</span>
        <AppIcon name="chevron-down" :size="18" class="shrink-0 text-muted transition-transform duration-(--motion-fold) ease-(--ease-out-premium) motion-reduce:transition-none" :class="open ? '' : '-rotate-90'" />
      </button>
    </h2>
    <FoldPanel :id="id" ref="list" :open="open">
      <ul class="ui-card divide-y divide-line overflow-hidden rounded-lg">
        <slot />
      </ul>
    </FoldPanel>
  </section>
</template>
