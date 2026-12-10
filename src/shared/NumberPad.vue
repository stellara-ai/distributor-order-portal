<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import { keypadAction, type KeypadFocus, openKeypad, pressKey } from './keypad'

const props = defineProps<{
  value: number
  /** How many digits it takes; a price takes more than a quantity. */
  maxDigits?: number
  /** The last key's label; "Done" unless the screen says otherwise. */
  doneLabel?: string
  /** What is being done, such as "Saving…": the last key shows a spinner, whose width never changes, and says this aloud. */
  busyLabel?: string
}>()
const emit = defineEmits<{ change: [value: number]; done: []; cancel: [] }>()

const { t } = useI18n()

/** A last-key label longer than this, such as "Substitute", is set smaller so it fits a narrow phone's key. */
const LONG_LABEL = 8

let state = openKeypad(props.value, props.maxDigits)
const root = ref<HTMLElement>()

function press(key: string) {
  state = pressKey(state, key)
  emit('change', state.value)
}

function done() {
  if (!props.busyLabel) emit('done')
}

/** The row or dialog the pad belongs to: keys pressed outside it are not the pad's. */
function owner(): Element | null {
  return root.value?.closest('dialog, li') ?? null
}

const textField = 'textarea, select, [contenteditable="true"], input:not([type="radio"], [type="checkbox"])'

function focusFor(target: EventTarget | null): KeypadFocus {
  if (!(target instanceof Element)) return 'elsewhere'
  if (target === document.body) {
    // Nothing has focus; but a dialog opened over the pad comes first.
    const dialog = document.querySelector('dialog[open]')
    return !dialog || dialog.contains(root.value ?? null) ? 'pad' : 'elsewhere'
  }
  if (!owner()?.contains(target) || target.matches(textField)) return 'elsewhere'
  return target.closest('button, a') ? 'button' : 'pad'
}

// A keyboard types into the open pad too, while focus is in its row or dialog. With a mouse and keyboard the
// customer's rows and cards hide the pad (owner, 2026-12-10): these keys are then the only way in, typed
// straight into the quantity, Enter or Esc to close.
function onKey(event: KeyboardEvent) {
  const action = keypadAction(event, focusFor(event.target))
  if (action === undefined) return
  event.preventDefault()
  if (action === 'done') done()
  else if (action === 'cancel') emit('cancel')
  else press(action.press)
}

/**
 * Moving on to a field, or anywhere else by keyboard, closes the pad. A tap on
 * another row's button does not: closing would shift the list under the finger.
 */
function onFocusIn(event: FocusEvent) {
  if (!(event.target instanceof Element) || owner()?.contains(event.target)) return
  if (event.target.matches(':focus-visible')) emit('cancel')
}

let opener: Element | null = null

onMounted(() => {
  opener = document.activeElement
  // Focus moves into the pad, so its keys work and a screen reader reaches it.
  root.value?.focus({ preventScroll: true })
  globalThis.addEventListener('keydown', onKey)
  document.addEventListener('focusin', onFocusIn)
  root.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
})

onBeforeUnmount(() => {
  globalThis.removeEventListener('keydown', onKey)
  document.removeEventListener('focusin', onFocusIn)
  // Closing from the pad gives focus back to the quantity it was opened from.
  if (root.value?.contains(document.activeElement) && opener instanceof HTMLElement && opener.isConnected) {
    opener.focus({ preventScroll: true })
  }
})

const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const
const zero = '0'
const keyClass =
  'pressable tabular flex h-12 items-center justify-center rounded-lg border border-key-edge bg-chosen text-xl font-semibold text-ink shadow-chosen active:bg-tap'
</script>

<template>
  <div
    ref="root"
    class="grid grid-cols-3 gap-1.5 rounded-lg outline-offset-4 pointer-coarse:outline-none"
    role="group"
    tabindex="-1"
    :aria-label="t('order.pad.label')"
    @mousedown.prevent
  >
    <button v-for="digit in digits" :key="digit" type="button" :class="keyClass" @click="press(digit)">
      {{ digit }}
    </button>
    <button type="button" :class="keyClass" :aria-label="t('order.pad.delete')" @click="press('back')">
      <AppIcon name="backspace" />
    </button>
    <button type="button" :class="keyClass" @click="press(zero)">
      {{ zero }}
    </button>
    <button
      type="button"
      class="pressable flex h-12 items-center justify-center rounded-lg bg-brand font-normal hc:font-semibold text-on-brand active:bg-brand-press"
      :class="(doneLabel ?? '').length > LONG_LABEL ? 'text-base @max-[18rem]/app:text-sm' : 'text-lg'"
      :aria-label="busyLabel"
      :aria-disabled="busyLabel ? true : undefined"
      @click="done"
    >
      <template v-if="busyLabel">
        <span class="size-6 animate-spin rounded-full border-3 border-on-brand/35 border-t-on-brand motion-reduce:hidden" aria-hidden="true" />
        <!-- Where motion is off, a still ring would not read as busy. -->
        <AppIcon name="more" class="hidden motion-reduce:block" />
      </template>
      <template v-else>{{ doneLabel ?? t('order.pad.done') }}</template>
    </button>
    <span class="sr-only" role="status">{{ busyLabel }}</span>
  </div>
</template>
