<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import SheetDialog from '@/shared/SheetDialog.vue'
import { undoKeyLabel } from './undoKey'

/** A "?" button, and the ? key, for the list of keys that work on the desk. */
const { t } = useI18n()
const sheet = useTemplateRef('sheet')

const helpKey = '?'
const rows = computed<{ keys: string[]; text: string }[]>(() => [
  { keys: ['↑', '↓'], text: t('office.keyboard.move') },
  { keys: ['→'], text: t('office.keyboard.lines') },
  { keys: ['←', 'Esc'], text: t('office.keyboard.back') },
  { keys: ['Enter'], text: t('office.keyboard.enter') },
  { keys: [undoKeyLabel()], text: t('office.keyboard.undo') },
  { keys: [helpKey], text: t('office.keyboard.help') },
])

function onKey(event: KeyboardEvent) {
  if (event.key !== helpKey || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return
  const target = event.target as HTMLElement
  if (target.closest('input, textarea, select, [contenteditable="true"]') || document.querySelector('dialog[open]')) return
  event.preventDefault()
  sheet.value?.open()
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div>
    <button
      type="button"
      class="pressable flex size-11 items-center justify-center rounded-lg border border-key-edge bg-key text-base font-normal hc:font-semibold text-muted hover:bg-tap active:bg-tap"
      :aria-label="t('office.keyboard.title')"
      :title="t('office.keyboard.title')"
      aria-haspopup="dialog"
      :aria-keyshortcuts="helpKey"
      @click="sheet?.open()"
    >
      <span aria-hidden="true">{{ helpKey }}</span>
    </button>
    <SheetDialog ref="sheet" :title="t('office.keyboard.title')">
      <dl class="px-4 py-2">
        <div v-for="row in rows" :key="row.text" class="grid grid-cols-[6rem_minmax(0,1fr)] items-baseline gap-x-3 border-b border-line py-2.5 last:border-0">
          <dt class="flex flex-wrap gap-1">
            <kbd v-for="key in row.keys" :key="key" class="rounded-lg border border-edge px-2 py-0.5 font-sans text-sm font-bold whitespace-nowrap">{{ key }}</kbd>
          </dt>
          <dd>{{ row.text }}</dd>
        </div>
      </dl>
    </SheetDialog>
  </div>
</template>
