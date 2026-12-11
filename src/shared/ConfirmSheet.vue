<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue'

import AsyncButton from './AsyncButton.vue'
import SheetDialog from './SheetDialog.vue'

/**
 * A question before something that cannot simply be taken back: a sheet from the bottom on a phone,
 * a dialog in the middle of anything wider. The safe choice is last, nearest the thumb, and has the
 * focus; the action that changes something is above it, red when it removes or cancels. While the
 * action is sent it shows that it is busy; a failure is said above the buttons, and the sheet stays.
 */
const {
  destructive = true,
  busy = false,
  closesOnConfirm = true,
} = defineProps<{
  title: string
  /** What it acts on, read before anything else: "Main kitchen · $698.66". */
  about?: string
  body?: string
  /** "Undo confirmation", "Empty order". */
  actionLabel: string
  /** "Keep confirmed", "Keep the order". */
  safeLabel: string
  destructive?: boolean
  busy?: boolean
  busyLabel?: string
  error?: string
  /** Off when the screen closes it itself once the action has worked. */
  closesOnConfirm?: boolean
}>()
const emit = defineEmits<{ confirm: []; close: [] }>()

const sheet = useTemplateRef('sheet')
const safe = useTemplateRef<HTMLButtonElement>('safe')

async function open() {
  sheet.value?.open()
  // The sheet rises a frame later; the safe choice takes the focus once it is there.
  await nextTick()
  requestAnimationFrame(() => requestAnimationFrame(() => safe.value?.focus()))
}

function confirm() {
  emit('confirm')
  if (closesOnConfirm) sheet.value?.close()
}

defineExpose({ open, close: () => sheet.value?.close() })
</script>

<template>
  <SheetDialog width="compact" ref="sheet" :title="title" @close="emit('close')">
    <div class="px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:px-5 sm:pb-5">
      <p v-if="about" class="tabular mb-1 font-semibold [overflow-wrap:anywhere]">{{ about }}</p>
      <p v-if="body" class="text-muted">{{ body }}</p>
      <slot />
      <p v-if="error" class="mt-3 text-sm font-semibold text-problem" role="alert">{{ error }}</p>
      <div class="mt-5 flex flex-col gap-2">
        <AsyncButton
          data-vaul-no-drag
          class="raised pressable min-h-12 rounded-lg px-4 font-semibold disabled:opacity-60"
          :class="destructive ? 'border border-problem text-problem active:bg-problem-tint' : 'bg-brand text-on-brand active:bg-brand-press'"
          :busy="busy"
          :label="actionLabel"
          :busy-label="busyLabel"
          @click="confirm"
        />
        <button
          ref="safe"
          type="button"
          data-vaul-no-drag
          class="raised pressable min-h-12 rounded-lg border border-key-edge bg-key px-4 font-normal hc:font-semibold active:bg-tap"
          @click="sheet?.close()"
        >
          {{ safeLabel }}
        </button>
      </div>
    </div>
  </SheetDialog>
</template>
