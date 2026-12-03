<script setup lang="ts">
import { onScopeDispose, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import SearchField from '@/shared/SearchField.vue'

/**
 * Finding orders on a desk, beside the views: the words typed in place (a keyboard is at hand),
 * searched after a short pause; Filters with how many are on; and Export of the orders found.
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

const button = 'raised pressable flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-key-edge bg-key px-3 font-normal hc:font-semibold active:bg-tap'
</script>

<template>
  <div class="flex min-w-0 items-center gap-2">
    <SearchField v-model="typed" class="min-w-0 flex-1" :label="t('office.find.searchPlaceholder')" :placeholder="t('office.find.searchPlaceholder')" />
    <button type="button" :class="button" aria-haspopup="dialog" @click="emit('filters')">
      <AppIcon name="filter" :size="20" />{{ filters > 0 ? t('office.find.filtersOn', { n: filters }) : t('office.find.filters') }}
    </button>
    <button v-if="exportable" type="button" :class="button" aria-haspopup="dialog" @click="emit('export')">
      <AppIcon name="download" :size="20" />{{ t('office.find.export') }}
    </button>
  </div>
</template>
