<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'

import AppIcon, { type IconName } from './AppIcon.vue'

/**
 * A desk's ⋯ beside a heading, opening a short menu under it (owner, 2026-12-12): what is done less often,
 * kept out of sight until asked for. What cannot be undone is red, and asks in its own sheet once chosen.
 * The same menu wherever a panel has one: the office's open order and the customer's order beside the list.
 */
export interface MoreItem {
  id: string
  label: string
  icon: IconName
  danger?: boolean
}
defineProps<{ label: string; items: MoreItem[] }>()
const emit = defineEmits<{ choose: [id: string] }>()

const button = useTemplateRef('button')
const menu = useTemplateRef<HTMLDialogElement>('menu')
const isOpen = ref(false)
const place = ref<Record<string, string>>({})

function open() {
  const box = button.value?.getBoundingClientRect()
  place.value = box ? { top: `${box.bottom + 4}px`, right: `${Math.max(8, document.documentElement.clientWidth - box.right)}px` } : {}
  menu.value?.showModal()
  isOpen.value = true
}

function choose(id: string) {
  menu.value?.close()
  emit('choose', id)
}
</script>

<template>
  <!-- One element, so a class given to the menu (its place beside a heading) lands on it. -->
  <div v-if="items.length > 0" class="shrink-0">
    <button
      ref="button"
      type="button"
      class="flex size-9 shrink-0 items-center justify-center rounded-md text-muted transition-colors duration-150 ease-out hover:bg-well hover:text-ink active:bg-tap motion-reduce:transition-none"
      :aria-label="label"
      :title="label"
      aria-haspopup="menu"
      :aria-expanded="isOpen"
      @click="open"
    >
      <AppIcon name="more" :size="20" />
    </button>
    <dialog
      ref="menu"
      class="ui-menu-dropdown fixed bottom-auto left-auto m-0 w-56 rounded-lg border border-line bg-ground p-1 text-ink shadow-float backdrop:bg-transparent"
      :style="place"
      :aria-label="label"
      @click.self="menu?.close()"
      @close="isOpen = false"
    >
      <div role="menu">
        <button
          v-for="item in items"
          :key="item.id"
          type="button"
          role="menuitem"
          class="flex min-h-10 w-full items-center gap-2 rounded-md px-2.5 text-left text-sm font-medium transition-colors duration-150 ease-out motion-reduce:transition-none"
          :class="item.danger ? 'text-problem hover:bg-problem-tint active:bg-problem-tint' : 'text-ink hover:bg-well active:bg-tap'"
          @click="choose(item.id)"
        >
          <AppIcon :name="item.icon" :size="16" class="shrink-0" />
          {{ item.label }}
        </button>
      </div>
    </dialog>
  </div>
</template>
