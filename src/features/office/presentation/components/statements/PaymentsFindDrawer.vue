<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import { vListKeys } from '@/shared/listKeys'
import SearchField from '@/shared/SearchField.vue'
import SheetDialog from '@/shared/SheetDialog.vue'

/** One thing found: a client, a statement or a payment, and where it opens. */
export interface FoundMoney {
  key: string
  title: string
  detail: string
  amount?: string
  to: RouteLocationRaw
}

/**
 * Searching the Payments screen (payments-spec.md, section 10): by client, statement, invoice or check
 * number, or amount, in the shared full-screen drawer, the field at the top. The screen finds; this
 * shows what it found.
 */
const props = defineProps<{ found: FoundMoney[]; searching: boolean }>()
const query = defineModel<string>({ required: true })
const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const typed = computed(() => query.value.trim())

function open() {
  query.value = ''
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })
const empty = computed(() => typed.value !== '' && props.found.length === 0 && !props.searching)
</script>

<template>
  <SheetDialog ref="sheet" :title="t('office.payments.search')" search>
    <template #pinned>
      <div class="px-4 pt-1 pb-3">
        <SearchField v-model="query" :label="t('office.payments.searchHint')" :placeholder="t('office.payments.searchHint')" />
      </div>
    </template>
    <p v-if="typed === ''" class="min-h-40 px-4 py-8 text-center text-muted">{{ t('office.payments.searchHint') }}</p>
    <p v-else-if="empty" class="min-h-40 px-4 py-8 text-center text-muted [overflow-wrap:anywhere]" role="status">{{ t('order.noMatches', { query: typed }) }}</p>
    <ul v-list-keys v-else class="min-h-40 border-t border-line pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
      <li v-for="item in found" :key="item.key" class="border-b border-line">
        <RouterLink :to="item.to" class="pressable flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-well active:bg-well" @click="sheet?.close()">
          <span class="min-w-0 flex-1">
            <span class="block font-semibold [overflow-wrap:anywhere]">{{ item.title }}</span>
            <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ item.detail }}</span>
          </span>
          <span v-if="item.amount" class="tabular shrink-0 font-semibold">{{ item.amount }}</span>
        </RouterLink>
      </li>
      <li v-if="searching" class="px-4 py-3 text-center text-sm text-muted" role="status">{{ t('common.loading') }}</li>
    </ul>
  </SheetDialog>
</template>
