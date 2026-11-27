<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import ConfirmSheet from '@/shared/ConfirmSheet.vue'

/** Before a confirmation is undone: the order may already be on its way. Keep confirmed is the default. */
defineProps<{ label: string }>()
const emit = defineEmits<{ undo: []; close: [] }>()

const { t } = useI18n()
const sheet = useTemplateRef('sheet')

defineExpose({ open: () => sheet.value?.open() })
</script>

<template>
  <ConfirmSheet
    ref="sheet"
    :title="t('office.notice.undoTitle')"
    :body="t('office.notice.undoWarning', { label })"
    :action-label="t('office.notice.undoConfirm')"
    :safe-label="t('office.notice.keepConfirmed')"
    @confirm="emit('undo')"
    @close="emit('close')"
  />
</template>
