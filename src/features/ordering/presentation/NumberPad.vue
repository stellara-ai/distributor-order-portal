<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import { openKeypad, pressKey } from './keypad'

const props = defineProps<{ value: number }>()
const emit = defineEmits<{ change: [value: number]; done: [] }>()

const { t } = useI18n()

let state = openKeypad(props.value)
const root = ref<HTMLElement>()

function press(key: string) {
  state = pressKey(state, key)
  emit('change', state.value)
}

// On a desktop the keyboard types into the open pad too.
function onKey(event: KeyboardEvent) {
  if (/^\d$/.test(event.key)) press(event.key)
  else if (event.key === 'Backspace') press('back')
  else if (event.key === 'Enter' || event.key === 'Escape') emit('done')
  else return
  event.preventDefault()
}

onMounted(() => {
  globalThis.addEventListener('keydown', onKey)
  root.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
})
onBeforeUnmount(() => globalThis.removeEventListener('keydown', onKey))

const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const
const zero = '0'
const keyClass =
  'pressable tabular flex h-12 items-center justify-center rounded-lg border border-line bg-ground text-xl font-semibold text-ink active:bg-well'
</script>

<template>
  <div
    ref="root"
    class="mt-2 grid scroll-mt-16 scroll-mb-36 grid-cols-3 gap-1.5 sm:ml-auto sm:max-w-80 lg:scroll-mb-6"
    role="group"
    :aria-label="t('order.pad.label')"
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
      {{ t('order.pad.done') }}
    </button>
  </div>
</template>
