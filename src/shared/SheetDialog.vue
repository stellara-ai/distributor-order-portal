<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * A sheet from the bottom on a phone, a dialog in the middle of anything wider. Escape, the close button and a tap outside all close it.
 * With `search`, it holds a field that filters what is below it: on a touch screen it fills the screen, the field stays at the top
 * under the title, and the keyboard covers only results. The field comes in the `pinned` slot.
 */
const props = defineProps<{ title: string; search?: boolean }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const id = useId()
const dialog = useTemplateRef('dialog')
/** Read once: a device does not change its kind of screen while a sheet is open. */
const fills = props.search && Boolean(globalThis.matchMedia?.('(pointer: coarse)').matches)

defineExpose({
  open: () => dialog.value?.showModal(),
  close: () => dialog.value?.close(),
})
</script>

<template>
  <dialog
    ref="dialog"
    class="w-full max-w-none overflow-y-auto overscroll-contain bg-ground p-0 text-ink shadow-float backdrop:bg-black/45"
    :class="fills ? 'm-0 h-dvh max-h-none pt-[env(safe-area-inset-top,0px)]' : 'm-0 mt-auto max-h-[90dvh] rounded-t-lg sm:m-auto sm:max-w-md sm:rounded-lg'"
    :data-keyboard="search ? 'own' : undefined"
    :aria-labelledby="id"
    @click.self="dialog?.close()"
    @close="emit('close')"
  >
    <div class="sticky top-0 z-10 border-b border-line bg-ground">
      <div class="flex items-center justify-between px-4 py-2">
        <h2 :id="id" class="text-lg font-bold">{{ title }}</h2>
        <button
          type="button"
          class="pressable -mr-2 flex size-11 items-center justify-center rounded-lg active:bg-well"
          :aria-label="t('order.close')"
          @click="dialog?.close()"
        >
          <AppIcon name="close" />
        </button>
      </div>
      <slot name="pinned" />
    </div>
    <!-- What a search finds keeps its height, so the sheet does not jump as the list grows or empties. -->
    <div :class="search ? 'min-h-[50dvh]' : undefined">
      <slot />
    </div>
  </dialog>
</template>
