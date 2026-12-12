<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * The order's one last action, never two, on a desk under ⋯ beside its name: Cancel order before it is
 * invoiced (in red), Void invoice once it is (its sheet may cancel the order too). Each asks in its own
 * sheet. None during the time to undo (Undo is in the bar), and none once delivered or canceled: then
 * ⋯ is not shown. A phone has the same action under Actions in its bar.
 */
defineProps<{ action?: { kind: 'void' | 'cancel'; label: string } }>()
const emit = defineEmits<{ void: []; cancel: [] }>()
const { t } = useI18n()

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

function choose(kind: 'void' | 'cancel') {
  menu.value?.close()
  if (kind === 'void') emit('void')
  else emit('cancel')
}
</script>

<template>
  <template v-if="action">
    <button
      ref="button"
      type="button"
      class="flex size-9 shrink-0 items-center justify-center rounded-md text-muted transition-colors duration-150 ease-out hover:bg-well hover:text-ink active:bg-tap motion-reduce:transition-none"
      :aria-label="t('office.moreActions')"
      :title="t('office.moreActions')"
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
      :aria-label="t('office.moreActions')"
      @click.self="menu?.close()"
      @close="isOpen = false"
    >
      <div role="menu">
        <button
          type="button"
          role="menuitem"
          class="flex min-h-10 w-full items-center gap-2 rounded-md px-2.5 text-left text-sm font-medium transition-colors duration-150 ease-out motion-reduce:transition-none"
          :class="action.kind === 'void' ? 'text-ink hover:bg-well active:bg-tap' : 'text-problem hover:bg-problem-tint active:bg-problem-tint'"
          @click="choose(action.kind)"
        >
          <AppIcon :name="action.kind === 'void' ? 'receipt' : 'close'" :size="16" class="shrink-0" />
          {{ action.label }}
        </button>
      </div>
    </dialog>
  </template>
</template>
