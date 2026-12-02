<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import SearchField from '@/shared/SearchField.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import { vListKeys } from '@/shared/listKeys'

/**
 * A kitchen to put on a route: found by its name or its client's, each saying the route it is on
 * now, so moving one from another route is never a surprise.
 */
const props = defineProps<{ kitchens: { id: string; name: string; clientName: string; onRoute?: string }[] }>()
const emit = defineEmits<{ pick: [id: string] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const query = ref('')

const typed = computed(() => query.value.trim())
const found = computed(() => {
  const words = typed.value.toLocaleLowerCase()
  return props.kitchens.filter((kitchen) => !words || `${kitchen.name} ${kitchen.clientName}`.toLocaleLowerCase().includes(words))
})

function open() {
  query.value = ''
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })
</script>

<template>
  <SheetDialog ref="sheet" :title="t('businessSettings.routes.pickKitchen')" search>
    <template #pinned>
      <div class="px-4 pt-1 pb-3">
        <SearchField v-model="query" :label="t('businessSettings.routes.searchLocations')" :placeholder="t('businessSettings.routes.searchLocations')" />
      </div>
    </template>
    <p v-if="kitchens.length === 0" class="min-h-40 px-4 py-8 text-center text-muted" role="status">{{ t('businessSettings.routes.allOnRoute') }}</p>
    <p v-else-if="found.length === 0" class="min-h-40 px-4 py-8 text-center text-muted [overflow-wrap:anywhere]" role="status">{{ t('order.noMatches', { query: typed }) }}</p>
    <ul v-list-keys v-else class="min-h-40 border-t border-line pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
      <li v-for="kitchen in found" :key="kitchen.id" class="border-b border-line">
        <button type="button" class="pressable flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-well active:bg-well" @click="emit('pick', kitchen.id)">
          <span class="min-w-0 flex-1">
            <span class="block font-semibold [overflow-wrap:anywhere]">{{ kitchen.name }}</span>
            <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ kitchen.clientName }}</span>
          </span>
          <span class="shrink-0 text-sm" :class="kitchen.onRoute ? 'text-muted' : 'font-semibold text-waiting'">
            {{ kitchen.onRoute ? t('businessSettings.routes.onRoute', { route: kitchen.onRoute }) : t('businessSettings.routes.unroutedTitle') }}
          </span>
        </button>
      </li>
    </ul>
  </SheetDialog>
</template>
