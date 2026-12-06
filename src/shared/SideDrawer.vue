<script setup lang="ts">
import { ref, watch } from 'vue'
import { DrawerContent, DrawerOverlay, DrawerPortal, DrawerRoot, DrawerTitle } from 'vaul-vue'

/**
 * A panel from the right edge, the full height of the screen, on phones and tablets: the order being
 * prepared, an order opened from the list. It slides in on Vaul's curve (0.5 s, cubic-bezier(0.32,
 * 0.72, 0, 1)) and is dragged back to the right to close; Escape, a tap outside and the panel's own
 * close button close it too. The panel draws its own heading; `title` names it for screen readers.
 * It is a side panel's glass (`.ui-side`), in the page color or, with `fill="card"`, the card color.
 * Other classes given go on the panel.
 *
 * `vaul-vue` is used only here and in `SheetDialog`.
 */
defineOptions({ inheritAttrs: false })
defineProps<{ title: string; fill?: 'page' | 'card' }>()
const emit = defineEmits<{ close: [] }>()

const isOpen = ref(false)
watch(isOpen, (open, was) => {
  if (was && !open) emit('close')
})

defineExpose({
  open: () => requestAnimationFrame(() => (isOpen.value = true)),
  close: () => (isOpen.value = false),
})
</script>

<template>
  <DrawerRoot v-model:open="isOpen" direction="right">
    <DrawerPortal>
      <DrawerOverlay class="fixed inset-0 z-50 bg-scrim" />
      <DrawerContent v-bind="$attrs" class="ui-side fixed inset-y-0 right-0 z-50 flex h-dvh w-full flex-col overflow-hidden text-ink shadow-float outline-none sm:w-[26rem]" :data-fill="fill === 'card' ? 'card' : undefined" :aria-describedby="undefined">
        <DrawerTitle class="sr-only">{{ title }}</DrawerTitle>
        <slot :close="() => (isOpen = false)" />
      </DrawerContent>
    </DrawerPortal>
  </DrawerRoot>
</template>
