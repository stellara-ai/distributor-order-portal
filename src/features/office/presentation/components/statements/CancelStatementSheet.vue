<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import ConfirmSheet from '@/shared/ConfirmSheet.vue'

/** Dropping a draft statement, with why in the person's own words; a sent one never changes. */
defineProps<{ about: string; busy: boolean; error?: string }>()
const emit = defineEmits<{ cancel: [reason: string] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const typed = ref('')
const missing = ref(false)

function open() {
  typed.value = ''
  missing.value = false
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

function confirm() {
  const reason = typed.value.trim()
  if (!reason) {
    missing.value = true
    return
  }
  emit('cancel', reason)
}
</script>

<template>
  <ConfirmSheet
    ref="sheet"
    :about="about"
    :title="t('office.statement.cancelTitle')"
    :body="t('office.statement.cancelBody')"
    :action-label="t('office.statement.cancel')"
    :safe-label="t('office.statement.keep')"
    destructive
    :busy="busy"
    :busy-label="t('common.saving')"
    :error="missing ? t('office.statement.whyNeeded') : error"
    :closes-on-confirm="false"
    @confirm="confirm"
  >
    <label class="mt-3 block">
      <span class="text-sm font-semibold">{{ t('office.statement.why') }}</span>
      <input v-model="typed" class="mt-1 h-12 w-full ui-field px-3 text-base" maxlength="280" autocomplete="off" data-vaul-no-drag @input="missing = false" />
    </label>
  </ConfirmSheet>
</template>
