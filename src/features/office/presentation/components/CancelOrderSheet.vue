<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import ConfirmSheet from '@/shared/ConfirmSheet.vue'

/**
 * The business cancels an order itself: why, picked from the usual reasons or written, then
 * "Cancel order" above "Keep order". The customer is told the reason as it reads here.
 */
/** `voids`: the number of the invoice canceling it voids, when it has one. */
const props = defineProps<{ reference: string; busy: boolean; error?: string; voids?: string }>()
const emit = defineEmits<{ cancel: [reason: string] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const reason = ref('')
const missing = ref(false)

const usual = computed(() => [t('office.businessCancel.reasons.stock'), t('office.businessCancel.reasons.called'), t('office.businessCancel.reasons.duplicate')])

function open() {
  reason.value = ''
  missing.value = false
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

function confirm() {
  const said = reason.value.trim()
  if (!said) {
    missing.value = true
    return
  }
  emit('cancel', said)
}
const shownError = computed(() => (missing.value ? t('office.businessCancel.needReason') : props.error))
</script>

<template>
  <ConfirmSheet
    ref="sheet"
    :title="t('office.businessCancel.title', { reference })"
    :body="voids ? t('office.businessCancel.bodyVoids', { number: voids }) : t('office.businessCancel.body')"
    :action-label="t('office.businessCancel.confirm')"
    :safe-label="t('office.businessCancel.keep')"
    :busy="busy"
    :busy-label="t('common.saving')"
    :error="shownError"
    :closes-on-confirm="false"
    @confirm="confirm"
  >
    <div class="mt-3 flex flex-wrap gap-2" data-vaul-no-drag>
      <button
        v-for="said in usual"
        :key="said"
        type="button"
        class="pressable min-h-11 rounded-lg px-3 font-semibold"
        :class="reason === said ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap'"
        :aria-pressed="reason === said"
        @click="(reason = said), (missing = false)"
      >
        {{ said }}
      </button>
    </div>
    <label class="mt-3 block" data-vaul-no-drag>
      <span class="quiet-label">{{ t('office.businessCancel.reason') }}</span>
      <input v-model="reason" class="mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base" maxlength="200" autocomplete="off" @input="missing = false" />
    </label>
  </ConfirmSheet>
</template>
