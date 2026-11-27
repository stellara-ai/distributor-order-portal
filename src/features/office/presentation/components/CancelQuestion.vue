<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import ConfirmSheet from '@/shared/ConfirmSheet.vue'

/** Canceling an order cannot be undone, so it asks first. Keeping it is the default. */
defineProps<{ reference: string }>()
const emit = defineEmits<{ cancel: [] }>()

const { t } = useI18n()
const sheet = useTemplateRef('sheet')

defineExpose({ open: () => sheet.value?.open() })
</script>

<template>
  <ConfirmSheet
    ref="sheet"
    :title="t('office.cancel.title', { reference })"
    :body="t('office.cancel.body')"
    :action-label="t('office.cancel.cancel')"
    :safe-label="t('order.back')"
    @confirm="emit('cancel')"
  />
</template>
