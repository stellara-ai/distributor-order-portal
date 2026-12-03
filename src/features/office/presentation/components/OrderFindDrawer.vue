<script setup lang="ts">
import { onScopeDispose, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { IsoDate } from '@core/ordering'
import SearchField from '@/shared/SearchField.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import type { OfficeOrder } from '../../model'
import OrderRows from './OrderRows.vue'

/**
 * Finding an order on a touch screen: the shared full-screen drawer, the field at its top and what
 * it finds under it, searched as it is typed after a short pause (order or invoice number, client,
 * location). Its words stay on the list when it closes, as a chip. A tap opens the order.
 */
const props = defineProps<{
  words?: string
  orders: readonly OfficeOrder[]
  matches?: number
  searching: boolean
  today: IsoDate | undefined
  deliveryLabel: (date: IsoDate) => string
  href: (reference: string) => string
}>()
const emit = defineEmits<{ words: [words: string]; open: [reference: string] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const field = useTemplateRef('field')
const typed = ref('')

function open() {
  typed.value = props.words ?? ''
  sheet.value?.open()
  requestAnimationFrame(() => field.value?.focus())
}
defineExpose({ open, close: () => sheet.value?.close() })

let pause: ReturnType<typeof setTimeout> | undefined
watch(typed, (now) => {
  clearTimeout(pause)
  pause = setTimeout(() => emit('words', now.trim()), 300)
})
onScopeDispose(() => clearTimeout(pause))

function choose(reference: string) {
  sheet.value?.close()
  emit('open', reference)
}
</script>

<template>
  <SheetDialog ref="sheet" :title="t('office.find.search')" search>
    <template #pinned>
      <div class="px-4 pt-1 pb-3">
        <SearchField ref="field" v-model="typed" :label="t('office.find.searchPlaceholder')" :placeholder="t('office.find.searchPlaceholder')" />
      </div>
    </template>
    <p v-if="typed.trim() && !searching && orders.length === 0" class="min-h-40 px-4 py-8 text-center text-muted [overflow-wrap:anywhere]" role="status">{{ t('order.noMatches', { query: typed.trim() }) }}</p>
    <div v-else class="px-2 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
      <p v-if="matches !== undefined" class="tabular px-2 pb-2 text-sm text-muted" aria-live="polite">{{ t('office.find.matches', matches) }}</p>
      <OrderRows :orders="orders" :today="today" :delivery-label="deliveryLabel" :href="href" @open="choose" />
    </div>
  </SheetDialog>
</template>
