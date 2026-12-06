<script setup lang="ts">
import { useId, useTemplateRef, watch } from 'vue'

import AppIcon from '@/shared/AppIcon.vue'
import FoldPanel from '@/shared/FoldPanel.vue'
import { revealOpened } from '@/shared/revealOpened'

/**
 * One part of the brand, by component (owner, 2026-12-06): its name and what it covers, folding open
 * to its sample and its settings, so the brand is set one component at a time instead of one long
 * page. One is open at a time; the brand screen keeps which in the address.
 */
const props = defineProps<{ title: string; hint: string; open: boolean }>()
const emit = defineEmits<{ toggle: [] }>()
const id = useId()
const heading = useTemplateRef('heading')
const body = useTemplateRef('body')

watch(
  () => props.open,
  (open) => open && void revealOpened(heading.value, () => body.value?.content),
)
</script>

<template>
  <section>
    <h2>
      <button
        ref="heading"
        type="button"
        class="pressable flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left active:bg-tap"
        :aria-expanded="open"
        :aria-controls="id"
        @click="emit('toggle')"
      >
        <span class="min-w-0 flex-1">
          <span class="block font-semibold">{{ title }}</span>
          <span class="block text-sm text-muted">{{ hint }}</span>
        </span>
        <AppIcon name="chevron-down" :size="20" class="shrink-0 text-muted transition-transform duration-(--motion-fold) ease-(--ease-out-premium) motion-reduce:transition-none" :class="open ? '' : '-rotate-90'" />
      </button>
    </h2>
    <FoldPanel :id="id" ref="body" :open="open">
      <div class="divide-y divide-line border-t border-line">
        <slot />
      </div>
    </FoldPanel>
  </section>
</template>
