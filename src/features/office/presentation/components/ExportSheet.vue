<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'

/**
 * Exporting the invoices of the orders shown: as a spreadsheet, or their PDFs in one ZIP. Each
 * button waits while the file is made, then the browser saves it. Says so when there is nothing to
 * export, or when it failed, beside the buttons.
 */
defineProps<{ busy?: 'sheet' | 'pdfs'; nothing: boolean; failed: boolean }>()
const emit = defineEmits<{ export: [kind: 'sheet' | 'pdfs'] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')
defineExpose({ open: () => sheet.value?.open(), close: () => sheet.value?.close() })

const button = 'raised pressable flex min-h-12 w-full items-center justify-center rounded-lg border border-key-edge bg-key px-4 font-normal hc:font-semibold active:bg-tap disabled:opacity-60'
</script>

<template>
  <SheetDialog ref="sheet" :title="t('office.find.export')">
    <div class="space-y-3 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]" data-vaul-no-drag>
      <p class="text-muted">{{ t('office.find.exportHint') }}</p>
      <AsyncButton :class="button" :busy="busy === 'sheet'" :disabled="busy !== undefined" :label="t('office.find.exportCsv')" :busy-label="t('office.find.exporting')" @click="emit('export', 'sheet')" />
      <AsyncButton :class="button" :busy="busy === 'pdfs'" :disabled="busy !== undefined" :label="t('office.find.exportZip')" :busy-label="t('office.find.exporting')" @click="emit('export', 'pdfs')" />
      <p v-if="failed" class="text-sm font-semibold text-problem" role="alert">{{ t('office.find.exportFailed') }}</p>
      <p v-else-if="nothing" class="text-sm text-muted" role="status">{{ t('office.find.exportNone') }}</p>
    </div>
  </SheetDialog>
</template>
