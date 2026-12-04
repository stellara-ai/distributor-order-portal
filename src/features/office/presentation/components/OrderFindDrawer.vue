<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import type { Suggestion } from '@core/orderSearch'
import SearchField from '@/shared/SearchField.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import SearchSuggestions from './SearchSuggestions.vue'

/**
 * Finding orders on a touch screen: the shared full-screen drawer, the field at its top and, under
 * it, what the typed text may mean (order, invoice, client, location, or everything holding it).
 * A tap picks one: it becomes a chip on the list and the drawer closes. The keyboard's Search
 * picks the first, the most exact.
 */
const props = defineProps<{ suggest: (typed: string) => Suggestion[] }>()
const emit = defineEmits<{ pick: [suggestion: Suggestion] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const field = useTemplateRef('field')
const typed = ref('')
const listId = useId()
const items = computed(() => props.suggest(typed.value))

function open() {
  typed.value = ''
  sheet.value?.open()
  requestAnimationFrame(() => field.value?.focus())
}
defineExpose({ open, close: () => sheet.value?.close() })

function pick(item: Suggestion) {
  sheet.value?.close()
  emit('pick', item)
}

function onKey(event: KeyboardEvent) {
  const first = items.value[0]
  if (event.key !== 'Enter' || !first) return
  event.preventDefault()
  pick(first)
}
</script>

<template>
  <SheetDialog ref="sheet" :title="t('find.search')" search>
    <template #pinned>
      <div class="px-4 pt-1 pb-3">
        <SearchField ref="field" v-model="typed" :label="t('find.searchPlaceholder')" :placeholder="t('find.searchPlaceholder')" @key="onKey" />
      </div>
    </template>
    <div class="min-h-40 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
      <p v-if="items.length === 0" class="px-4 py-8 text-center text-muted">{{ t('find.typeToFind') }}</p>
      <SearchSuggestions v-else :id="listId" :items="items" @pick="pick" />
    </div>
  </SheetDialog>
</template>
