<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from './AppIcon.vue'

/**
 * A search field, with its own clear button: the browser's is small and in a color of its own.
 * With `opens`, it only opens the full-screen search: on a touch screen the typing happens there.
 * Every screen names what it searches (`label`, read aloud; `placeholder`, shown): there is no
 * default, so no search ever says it looks for the wrong thing.
 */
const query = defineModel<string>({ required: true })
defineProps<{
  opens?: boolean
  label: string
  placeholder: string
  /** A list of suggestions under the field (`listbox`), and the one the arrow keys are on (`active`). */
  listbox?: { id: string; expanded: boolean; active?: string }
}>()
const emit = defineEmits<{ open: []; key: [event: KeyboardEvent] }>()

const { t } = useI18n()
const input = useTemplateRef('input')

function clear() {
  query.value = ''
  input.value?.focus()
}

defineExpose({ focus: () => input.value?.focus() })
</script>

<template>
  <div class="relative">
    <label class="block">
      <span class="sr-only">{{ label }}</span>
      <AppIcon name="search" :size="20" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
      <input
        ref="input"
        v-model="query"
        type="search"
        maxlength="120"
        enterkeyhint="search"
        autocomplete="off"
        autocorrect="off"
        :placeholder="placeholder"
        :readonly="opens"
        :aria-haspopup="opens ? 'dialog' : listbox ? 'listbox' : undefined"
        :role="listbox ? 'combobox' : undefined"
        :aria-controls="listbox?.id"
        :aria-expanded="listbox ? listbox.expanded : undefined"
        :aria-activedescendant="listbox?.active"
        :aria-autocomplete="listbox ? 'list' : undefined"
        @keydown="emit('key', $event)"
        @click="opens && emit('open')"
        @keydown.enter="opens && emit('open')"
        class="h-12 w-full rounded-lg border border-key-edge bg-key pl-10 md:h-13 text-base placeholder:text-muted focus:outline-none focus-visible:ring-3 focus-visible:ring-brand-text [&::-webkit-search-cancel-button]:appearance-none"
        :class="query ? 'pr-12' : 'pr-3'"
      />
    </label>
    <button
      v-if="query && !opens"
      type="button"
      class="pressable absolute top-1/2 right-0.5 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-ink active:bg-well"
      :aria-label="t('order.searchClear')"
      @click="clear"
    >
      <AppIcon name="close" :size="20" />
    </button>
  </div>
</template>
