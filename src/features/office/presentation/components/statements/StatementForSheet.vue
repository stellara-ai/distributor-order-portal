<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import { useFormat } from '@/shared/format'
import { vListKeys } from '@/shared/listKeys'
import LoadingSpinner from '@/shared/LoadingSpinner.vue'
import SheetDialog from '@/shared/SheetDialog.vue'

/**
 * Who a statement is for, when the client has more than one location owing (owner, 2026-12-07): the
 * whole client, every invoice it owes, or one location's, every invoice that location owes. Never
 * invoices picked one by one: a statement is all that is open.
 */
export interface StatementFor {
  clientName: string
  owedCents: number
  places: { locationId: string; locationName: string; owedCents: number }[]
}
defineProps<{
  target?: StatementFor
  /** The choice being prepared: a location's id, or `all`. */
  busy?: string
  /** Why it was not prepared. */
  error?: string
}>()
const emit = defineEmits<{ pick: [locationId?: string]; close: [] }>()
const { t } = useI18n()
const format = useFormat()
const sheet = useTemplateRef('sheet')
defineExpose({ open: () => sheet.value?.open(), close: () => sheet.value?.close() })
const row = 'pressable flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-well active:bg-well disabled:opacity-60'
</script>

<template>
  <SheetDialog ref="sheet" :title="t('office.statement.prepare')" @close="emit('close')">
    <div v-if="target" class="pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
      <p class="px-4 pb-3 text-muted [overflow-wrap:anywhere]">{{ t('office.statement.forWhom', { client: target.clientName }) }}</p>
      <p v-if="error" class="px-4 pb-3 text-sm font-semibold text-problem" role="alert">{{ error }}</p>
      <ul v-list-keys class="border-t border-line">
        <li class="border-b border-line">
          <button type="button" :class="row" :disabled="busy !== undefined" :aria-busy="busy === 'all'" @click="emit('pick')">
            <span class="min-w-0 flex-1">
              <span class="block font-semibold">{{ t('office.statement.allLocations') }}</span>
              <span class="block text-sm text-muted">{{ t('office.statement.locationCount', target.places.length) }}</span>
            </span>
            <LoadingSpinner v-if="busy === 'all'" :size="18" />
            <span class="tabular shrink-0 font-semibold">{{ format.money(target.owedCents) }}</span>
            <AppIcon name="chevron-right" :size="18" class="shrink-0 text-muted" />
          </button>
        </li>
        <li v-for="place in target.places" :key="place.locationId" class="border-b border-line">
          <button type="button" :class="row" :disabled="busy !== undefined" :aria-busy="busy === place.locationId" @click="emit('pick', place.locationId)">
            <span class="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{{ place.locationName }}</span>
            <LoadingSpinner v-if="busy === place.locationId" :size="18" />
            <span class="tabular shrink-0">{{ format.money(place.owedCents) }}</span>
            <AppIcon name="chevron-right" :size="18" class="shrink-0 text-muted" />
          </button>
        </li>
      </ul>
    </div>
  </SheetDialog>
</template>
