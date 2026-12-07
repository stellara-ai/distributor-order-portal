<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import ConfirmSheet from '@/shared/ConfirmSheet.vue'
import type { ReasonPick } from '../../model'
import ReasonPicker from './ReasonPicker.vue'
import { type ActionReasons, pickOf, wordsMissing } from './reasonPick'

/**
 * The business cancels an order itself, saying why if it wants (owner, 2026-12-04): one of its own
 * reasons, or Other with its own words, which the business may ask for (owner, 2026-12-06), or none.
 * Then "Cancel order" above "Keep order". The customer is told the reason when there is one.
 */
const props = defineProps<{
  reference: string
  /** What it cancels: where it goes and its total. */
  about?: string
  busy: boolean
  error?: string
  reasons: ActionReasons
}>()
const emit = defineEmits<{ cancel: [pick: ReasonPick] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')

const picked = ref('')
const typed = ref('')
const missing = ref(false)

function open() {
  picked.value = ''
  typed.value = ''
  missing.value = false
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

function confirm() {
  if (wordsMissing(picked.value, typed.value, props.reasons.cancelOtherWords)) {
    missing.value = true
    return
  }
  emit('cancel', pickOf(picked.value, typed.value))
}
const shownError = computed(() => (missing.value ? t('office.reasons.otherNeedsWords') : props.error))
</script>

<template>
  <ConfirmSheet
    ref="sheet"
    :about="about"
    :title="t('office.businessCancel.title', { reference })"
    :body="t('office.businessCancel.body')"
    :action-label="t('office.businessCancel.confirm')"
    :safe-label="t('office.businessCancel.keep')"
    :busy="busy"
    :busy-label="t('common.saving')"
    :error="shownError"
    :closes-on-confirm="false"
    @confirm="confirm"
  >
    <p class="quiet-label mt-3">{{ t('office.businessCancel.reasonOptional') }}</p>
    <ReasonPicker v-model:picked="picked" v-model:typed="typed" :reasons="reasons.cancel" :label="t('office.businessCancel.reasons.other')" :maxlength="200" @input="missing = false" />
  </ConfirmSheet>
</template>
