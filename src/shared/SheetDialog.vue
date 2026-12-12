<script setup lang="ts">
import { ref, useId, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DrawerContent, DrawerHandle, DrawerOverlay, DrawerPortal, DrawerRoot, DrawerTitle } from 'vaul-vue'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * The app's one sheet. On a phone it rises from the bottom as the phone's own sheets do (Vaul, Emil
 * Kowalski's: 0.5 s on cubic-bezier(0.32, 0.72, 0, 1), dragged down to close past a quarter of its
 * height or with a flick, the screen behind scaled back); anything wider gets a dialog in the
 * middle. Escape, the close button and a tap outside all close it. With `search`, it holds a field
 * that filters what is below it: on a touch screen it fills the screen, the field stays at the top
 * under the title, the keyboard covers only results, and only the handle drags. The field comes in
 * the `pinned` slot. A sheet with a heading of its own puts it in the `header` slot (given `close`), in place of
 * the title row; the title is then read to screen readers only. Its actions may come in the `footer` slot
 * (given `close`): kept in sight at the foot while what is above them scrolls, on a line of their own.
 *
 * `vaul-vue` is used nowhere else, so it can be swapped here alone.
 */
const props = defineProps<{
  title: string
  search?: boolean
  /** The Action Center's own near-white surface, a breath of the main color, instead of the page's. */
  surface?: 'actions'
  /**
   * Wider than a phone, a dialog of a standard width (owner, 2026-12-12: never a narrow column on a desk);
   * `compact` for a short question or a small pick (a confirm, a day, a call), which reads better narrow;
   * `wide` (up to 920 px, a gutter kept) for one that sets things beside what they hold, in columns (`DialogColumns`).
   */
  width?: 'compact' | 'wide'
}>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const id = useId()
const dialog = useTemplateRef('dialog')
/** Read once: a device does not change its kind of screen while a sheet is open. */
const phone = Boolean(globalThis.matchMedia?.('(max-width: 639px)').matches)
const fills = props.search && Boolean(globalThis.matchMedia?.('(pointer: coarse)').matches)

const isOpen = ref(false)
watch(isOpen, (open, was) => {
  if (was && !open) emit('close')
  if (open) scrolled.value = false
})

/**
 * The line under the heading shows only once something has scrolled under it, as a phone's own
 * sheets do (owner, 2026-12-05): a sheet that fits has none, one that scrolls gains it.
 */
const scrolled = ref(false)
const onScroll = (event: Event) => (scrolled.value = (event.target as HTMLElement).scrollTop > 0)
const edge = 'border-b transition-colors duration-150 motion-reduce:transition-none'

/**
 * Opens a frame later on a phone: when one sheet closes and the next opens at once (a product picked,
 * back to the line), the closing one's cleanup would otherwise undo the screen's scale-back.
 */
function openSheet() {
  requestAnimationFrame(() => (isOpen.value = true))
}

defineExpose({
  open: () => {
    scrolled.value = false
    if (phone) openSheet()
    else {
      dialog.value?.showModal()
      dialog.value?.scrollTo({ top: 0 })
    }
  },
  close: () => (phone ? (isOpen.value = false) : dialog.value?.close()),
})
</script>

<template>
  <DrawerRoot v-if="phone" v-model:open="isOpen" should-scale-background :handle-only="fills">
    <DrawerPortal>
      <!-- Above the side drawers (z-50): a sheet can open from one, never the other way round. -->
      <DrawerOverlay class="fixed inset-0 z-[60] bg-scrim" />
      <DrawerContent
        class="fixed inset-x-0 bottom-0 z-[60] flex flex-col ui-sheet text-ink shadow-float outline-none"
        :class="fills ? 'h-dvh pt-[env(safe-area-inset-top,0px)]' : 'max-h-[90dvh] rounded-t-[28px]'"
        :data-surface="surface"
        :data-keyboard="search ? 'own' : undefined"
        :aria-describedby="undefined"
      >
        <DrawerHandle class="mx-auto mt-2 mb-1 h-1.5 w-10 shrink-0 rounded-full bg-tap" />
        <div class="shrink-0" :class="[edge, scrolled ? 'border-line' : 'border-transparent']">
          <template v-if="$slots.header">
            <DrawerTitle as="h2" class="sr-only">{{ title }}</DrawerTitle>
            <slot name="header" :close="() => (isOpen = false)" />
          </template>
          <div v-else class="flex items-center justify-between px-4 pb-2">
            <DrawerTitle as="h2" class="text-lg font-bold">{{ title }}</DrawerTitle>
            <button type="button" data-vaul-no-drag class="pressable -mr-2 flex size-11 items-center justify-center rounded-lg active:bg-well" :aria-label="t('order.close')" @click="isOpen = false">
              <AppIcon name="close" />
            </button>
          </div>
          <slot name="pinned" />
        </div>
        <!-- What a search finds keeps its height, so the sheet does not jump as the list grows or empties. -->
        <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain" :class="search ? 'min-h-[50dvh]' : undefined" @scroll.passive="onScroll">
          <slot />
        </div>
        <div v-if="$slots.footer" class="shrink-0 border-t border-line pb-[env(safe-area-inset-bottom,0px)]">
          <slot name="footer" :close="() => (isOpen = false)" />
        </div>
      </DrawerContent>
    </DrawerPortal>
  </DrawerRoot>
  <dialog
    v-else
    ref="dialog"
    class="w-full overflow-y-auto overscroll-contain ui-dialog p-0 text-ink shadow-float backdrop:bg-scrim"
    :data-surface="surface"
    :class="fills ? 'm-0 h-dvh max-h-none max-w-none pt-[env(safe-area-inset-top,0px)]' : ['m-auto rounded-lg', width === 'wide' ? 'max-h-[88dvh] max-w-[min(57.5rem,calc(100%-3rem))]' : 'max-h-[90dvh]', { compact: 'max-w-md', wide: '', none: 'max-w-xl' }[width ?? 'none']]"
    :data-keyboard="search ? 'own' : undefined"
    :aria-labelledby="id"
    @click.self="dialog?.close()"
    @close="emit('close')"
    @scroll.passive="onScroll"
  >
    <div class="ui-dialog-header sticky top-0 z-10" :class="[edge, scrolled ? 'border-line' : 'border-transparent']" :data-scrolled="scrolled ? 'true' : undefined">
      <template v-if="$slots.header">
        <h2 :id="id" class="sr-only">{{ title }}</h2>
        <slot name="header" :close="() => dialog?.close()" />
      </template>
      <div v-else class="flex items-center justify-between px-4 py-2">
        <h2 :id="id" class="text-lg font-bold">{{ title }}</h2>
        <button type="button" class="pressable -mr-2 flex size-11 items-center justify-center rounded-lg active:bg-well" :aria-label="t('order.close')" @click="dialog?.close()">
          <AppIcon name="close" />
        </button>
      </div>
      <slot name="pinned" />
    </div>
    <div :class="search ? 'min-h-[50dvh]' : undefined">
      <slot />
    </div>
    <!-- What scrolls passes under its actions, so they always have the heading's fill, from the business's glass. -->
    <div v-if="$slots.footer" class="ui-dialog-header sticky bottom-0 z-10 border-t border-line" data-scrolled="true">
      <slot name="footer" :close="() => dialog?.close()" />
    </div>
  </dialog>
</template>
