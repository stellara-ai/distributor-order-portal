<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import ConfirmSheet from '@/shared/ConfirmSheet.vue'

/** "Order again" while an order is being prepared: its products are replaced only when the chef says so. */
defineProps<{ productCount: number }>()
const emit = defineEmits<{ replace: [] }>()

const { t } = useI18n()
const sheet = useTemplateRef('sheet')

defineExpose({ open: () => sheet.value?.open() })
</script>

<template>
  <ConfirmSheet
    ref="sheet"
    :title="t('order.replaceTitle')"
    :body="t('order.replaceBody', productCount)"
    :action-label="t('order.replaceConfirm')"
    :safe-label="t('order.keepCurrent')"
    :destructive="false"
    @confirm="emit('replace')"
  />
</template>
