<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import ConfirmSheet from '@/shared/ConfirmSheet.vue'
import type { ReverseKind } from '../../model/payments'

/**
 * Taking a whole payment back, with why (payments-spec.md, section 9): it bounced, it was recorded
 * twice, it was the wrong client, or Other in the person's own words. Its invoices owe again; the
 * payment stays on record as reversed.
 */
defineProps<{ about?: string; busy: boolean; error?: string }>()
const emit = defineEmits<{ reverse: [kind: ReverseKind, reason: string] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')

type Why = 'bounced' | 'twice' | 'wrongClient' | 'other'
const whys: Why[] = ['bounced', 'twice', 'wrongClient', 'other']
const words: Record<Why, () => string> = {
  bounced: () => t('office.payment.why.bounced'),
  twice: () => t('office.payment.why.twice'),
  wrongClient: () => t('office.payment.why.wrongClient'),
  other: () => t('office.payment.why.other'),
}
const picked = ref<Why>()
const typed = ref('')
const missing = ref(false)

function open() {
  picked.value = undefined
  typed.value = ''
  missing.value = false
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

function confirm() {
  const why = picked.value
  const said = why === 'other' ? typed.value.trim() : why ? words[why]() : ''
  if (!why || !said) {
    missing.value = true
    return
  }
  emit('reverse', why === 'bounced' ? 'bounced' : 'mistake', said)
}
const shownError = computed(() => (missing.value ? t('office.payment.whyNeeded') : undefined))
</script>

<template>
  <ConfirmSheet
    ref="sheet"
    :about="about"
    :title="t('office.payment.reverseTitle')"
    :body="t('office.payment.reverseBody')"
    :action-label="t('office.payment.reverse')"
    :safe-label="t('office.payment.keep')"
    destructive
    :busy="busy"
    :busy-label="t('common.saving')"
    :error="shownError ?? error"
    :closes-on-confirm="false"
    @confirm="confirm"
  >
    <div class="mt-3 flex flex-wrap gap-2" role="group" :aria-label="t('office.payment.why.label')" data-vaul-no-drag>
      <button
        v-for="why in whys"
        :key="why"
        type="button"
        class="pressable min-h-11 rounded-lg px-3 font-semibold"
        :class="picked === why ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap'"
        :aria-pressed="picked === why"
        @click="picked = why; missing = false"
      >
        {{ words[why]() }}
      </button>
    </div>
    <input
      v-if="picked === 'other'"
      v-model="typed"
      class="mt-3 h-12 w-full ui-field px-3 text-base"
      maxlength="280"
      autocomplete="off"
      :aria-label="t('office.payment.why.other')"
      data-vaul-no-drag
      @input="missing = false"
    />
  </ConfirmSheet>
</template>
