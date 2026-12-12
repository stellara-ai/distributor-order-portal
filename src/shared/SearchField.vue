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
const props = defineProps<{
  opens?: boolean
  label: string
  placeholder: string
  /** 40px tall, for a desk's toolbar beside other 40px tools; touch screens keep the full height. */
  compact?: boolean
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
      <AppIcon name="search" :size="compact ? 18 : 20" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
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
        class="ui-outline w-full rounded-lg pl-10 placeholder:text-muted focus:outline-none focus-visible:border-brand-edge focus-visible:ring-3 focus-visible:ring-brand-text/25 [&::-webkit-search-cancel-button]:appearance-none"
        :class="[query ? 'pr-12' : 'pr-3', props.compact ? 'h-10 text-[0.9375rem] pointer-coarse:h-12 pointer-coarse:text-base' : 'h-12 text-base md:h-13']"
      />
    </label>
    <button
      v-if="query && !opens"
      type="button"
      class="pressable absolute top-1/2 right-0.5 flex -translate-y-1/2 items-center justify-center rounded-lg text-ink active:bg-well"
      :class="props.compact ? 'size-9 pointer-coarse:size-11' : 'size-11'"
      :aria-label="t('order.searchClear')"
      @click="clear"
    >
      <AppIcon name="close" :size="20" />
    </button>
  </div>
</template>
