<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import ConfirmSheet from '@/shared/ConfirmSheet.vue'

/**
 * Before the office is asked to cancel an order: it decides, and what was not saved is lost. Keeping
 * the order is the default. The screen closes it once the request is sent; a failure is said in it.
 */
defineProps<{ reference: string; unsaved: boolean; busy: boolean; failed: boolean; /** Refused: the person may not change this order. */ refused?: boolean }>()
const emit = defineEmits<{ ask: [] }>()

const { t } = useI18n()
const sheet = useTemplateRef('sheet')

defineExpose({ open: () => sheet.value?.open(), close: () => sheet.value?.close() })
</script>

<template>
  <ConfirmSheet
    ref="sheet"
    :title="t('order.cancel.askTitle', { reference })"
    :body="t('order.cancel.askBody')"
    :action-label="t('order.cancel.ask')"
    :safe-label="t('order.cancel.keep')"
    :busy="busy"
    :busy-label="t('order.cancel.asking')"
    :error="failed ? (refused ? t('common.notAllowed') : t('order.cancel.failed')) : undefined"
    :closes-on-confirm="false"
    @confirm="emit('ask')"
  >
    <p v-if="unsaved" class="mt-2 text-muted">{{ t('order.cancel.askUnsaved') }}</p>
  </ConfirmSheet>
</template>
