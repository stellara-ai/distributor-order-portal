<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { useFormat } from '@/shared/format'
import { vListKeys } from '@/shared/listKeys'
import SearchField from '@/shared/SearchField.vue'
import SheetDialog from '@/shared/SheetDialog.vue'

/**
 * The one way the office picks a client (to record its payment, to prepare its statement): the
 * shared full-screen drawer, found by name, those owing first with what they owe.
 */
export interface PickableClient {
  id: string
  name: string
  owedCents?: number
}
const props = defineProps<{ title: string; clients: PickableClient[]; loading?: boolean; /** Why the one picked could not go on. */ error?: string }>()
const emit = defineEmits<{ pick: [client: PickableClient] }>()
const { t } = useI18n()
const format = useFormat()
const sheet = useTemplateRef('sheet')
const query = ref('')

const typed = computed(() => query.value.trim())
const found = computed(() => {
  const words = typed.value.toLocaleLowerCase()
  return props.clients
    .filter((client) => !words || client.name.toLocaleLowerCase().includes(words))
    .sort((a, b) => (b.owedCents ?? 0) - (a.owedCents ?? 0) || a.name.localeCompare(b.name))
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
        <SearchField v-model="query" :label="t('office.payments.findClient')" :placeholder="t('office.payments.findClient')" />
      </div>
    </template>
    <p v-if="error" class="px-4 pb-3 text-sm font-semibold text-problem" role="alert">{{ error }}</p>
    <p v-if="loading" class="min-h-40 px-4 py-8 text-center text-muted" role="status">{{ t('common.loading') }}</p>
    <p v-else-if="clients.length === 0" class="min-h-40 px-4 py-8 text-center text-muted" role="status">{{ t('businessSettings.clients.empty') }}</p>
    <p v-else-if="found.length === 0" class="min-h-40 px-4 py-8 text-center text-muted [overflow-wrap:anywhere]" role="status">{{ t('order.noMatches', { query: typed }) }}</p>
    <ul v-list-keys v-else class="min-h-40 border-t border-line pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
      <li v-for="client in found" :key="client.id" class="border-b border-line">
        <button type="button" class="pressable flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-well active:bg-well" @click="emit('pick', client)">
          <span class="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{{ client.name }}</span>
          <span v-if="client.owedCents" class="tabular shrink-0 text-sm text-muted">{{ t('office.clientMoney.owes', { amount: format.money(client.owedCents) }) }}</span>
        </button>
      </li>
    </ul>
  </SheetDialog>
</template>
