<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import ConfirmSheet from '@/shared/ConfirmSheet.vue'

/** Emptying the order being prepared, like a cart: only when the chef says so. */
defineProps<{ itemCount: number }>()
const emit = defineEmits<{ clear: [] }>()

const { t } = useI18n()
const sheet = useTemplateRef('sheet')

defineExpose({ open: () => sheet.value?.open() })
</script>

<template>
  <ConfirmSheet
    ref="sheet"
    :title="t('order.clear.title')"
    :body="t('order.clear.body', itemCount)"
    :action-label="t('order.clear.action')"
    :safe-label="t('order.keepCurrent')"
    @confirm="emit('clear')"
  />
</template>
