<script setup lang="ts">
import { onScopeDispose, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import SearchField from '@/shared/SearchField.vue'

/**
 * Finding orders on a desk, beside the views: the words typed in place (a keyboard is at hand),
 * searched after a short pause, the field taking the room there is; then Filters (how many are on,
 * on a badge) and Export, as icons named for a screen reader and on hover.
 */
const props = defineProps<{ words?: string; filters: number; exportable: boolean }>()
const emit = defineEmits<{ words: [words: string]; filters: []; export: [] }>()
const { t } = useI18n()

const typed = ref(props.words ?? '')
watch(
  () => props.words,
  (now) => {
    if ((now ?? '') !== typed.value.trim()) typed.value = now ?? ''
  },
)
let pause: ReturnType<typeof setTimeout> | undefined
watch(typed, (now) => {
  clearTimeout(pause)
  pause = setTimeout(() => {
    if (now.trim() !== (props.words ?? '')) emit('words', now.trim())
  }, 300)
})
onScopeDispose(() => clearTimeout(pause))

const icon = 'raised pressable relative flex size-11 shrink-0 items-center justify-center rounded-lg border border-key-edge bg-key active:bg-tap'
</script>

<template>
  <div class="flex min-w-0 items-center gap-2">
    <SearchField v-model="typed" class="min-w-0 flex-1" :label="t('find.searchPlaceholder')" :placeholder="t('find.searchPlaceholder')" />
    <button type="button" :class="icon" aria-haspopup="dialog" :aria-label="filters > 0 ? t('find.filtersOn', { n: filters }) : t('find.filters')" :title="t('find.filters')" @click="emit('filters')">
      <AppIcon name="filter" :size="20" />
      <span v-if="filters > 0" class="tabular absolute -top-1.5 -right-1.5 flex min-w-5 items-center justify-center rounded-full bg-brand px-1 text-xs leading-5 font-bold text-on-brand" aria-hidden="true">{{ filters }}</span>
    </button>
    <button v-if="exportable" type="button" :class="icon" aria-haspopup="dialog" :aria-label="t('find.export')" :title="t('find.export')" @click="emit('export')">
      <AppIcon name="download" :size="20" />
    </button>
  </div>
</template>
