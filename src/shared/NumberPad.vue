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
}>()
const emit = defineEmits<{ change: [value: number]; done: []; cancel: [] }>()

const { t } = useI18n()

let state = openKeypad(props.value, props.maxDigits)
const root = ref<HTMLElement>()

function press(key: string) {
  state = pressKey(state, key)
  emit('change', state.value)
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

// A keyboard types into the open pad too, while focus is in its row or dialog.
function onKey(event: KeyboardEvent) {
  const action = keypadAction(event, focusFor(event.target))
  if (action === undefined) return
  event.preventDefault()
  if (action === 'done') emit('done')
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
  'pressable tabular flex h-12 items-center justify-center rounded-lg border border-edge bg-ground text-xl font-semibold text-ink active:bg-well'
</script>

<template>
  <div
    ref="root"
    class="grid grid-cols-3 gap-1.5 rounded-lg outline-offset-4"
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
      class="pressable flex h-12 items-center justify-center rounded-lg bg-brand text-lg font-bold text-on-brand active:bg-brand-press"
      @click="emit('done')"
    >
      {{ doneLabel ?? t('order.pad.done') }}
    </button>
  </div>
</template>
