<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import SearchField from '@/shared/SearchField.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import { vListKeys } from '@/shared/listKeys'

/**
 * The one way the office picks a location (a stop for a route, the place to see as a customer):
 * the shared full-screen drawer, found by its name or its client's, each row both names. A row may
 * carry a note at its end (the route it is on now), `flagged` when it asks to be noticed.
 */
export interface PickableLocation {
  id: string
  name: string
  clientName: string
  note?: string
  flagged?: boolean
}
const props = defineProps<{ title: string; locations: PickableLocation[]; /** Said when there is none to pick at all. */ none: string; /** Why the one picked could not be opened. */ error?: string }>()
const emit = defineEmits<{ pick: [id: string] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const query = ref('')

const typed = computed(() => query.value.trim())
const found = computed(() => {
  const words = typed.value.toLocaleLowerCase()
  return props.locations.filter((location) => !words || `${location.name} ${location.clientName}`.toLocaleLowerCase().includes(words))
})

function open() {
  query.value = ''
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })
</script>

<template>
  <SheetDialog ref="sheet" :title="title" search>
    <template #pinned>
      <div class="px-4 pt-1 pb-3">
        <SearchField v-model="query" :label="t('businessSettings.routes.searchLocations')" :placeholder="t('businessSettings.routes.searchLocations')" />
      </div>
    </template>
    <p v-if="error" class="px-4 pb-3 text-sm font-semibold text-problem" role="alert">{{ error }}</p>
    <p v-if="locations.length === 0" class="min-h-40 px-4 py-8 text-center text-muted" role="status">{{ none }}</p>
    <p v-else-if="found.length === 0" class="min-h-40 px-4 py-8 text-center text-muted [overflow-wrap:anywhere]" role="status">{{ t('order.noMatches', { query: typed }) }}</p>
    <ul v-list-keys v-else class="min-h-40 border-t border-line pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
      <li v-for="location in found" :key="location.id" class="border-b border-line">
        <button type="button" class="pressable flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-well active:bg-well" @click="emit('pick', location.id)">
          <span class="min-w-0 flex-1">
            <span class="block font-semibold [overflow-wrap:anywhere]">{{ location.name }}</span>
            <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ location.clientName }}</span>
          </span>
          <span v-if="location.note" class="shrink-0 text-sm" :class="location.flagged ? 'font-semibold text-waiting' : 'text-muted'">{{ location.note }}</span>
        </button>
      </li>
    </ul>
  </SheetDialog>
</template>
