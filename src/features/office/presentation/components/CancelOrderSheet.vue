<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import ConfirmSheet from '@/shared/ConfirmSheet.vue'

/**
 * The business cancels an order itself, saying why if it wants (owner, 2026-12-04): one of the
 * usual reasons, or Other with its own words, or none. Tapping the chosen one again lets it go.
 * Then "Cancel order" above "Keep order". The customer is told the reason when there is one.
 */
defineProps<{
  reference: string
  /** What it cancels: where it goes and its total. */
  about?: string
  busy: boolean
  error?: string
}>()
const emit = defineEmits<{ cancel: [reason: string] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const field = useTemplateRef('field')

type Choice = 'stock' | 'called' | 'duplicate' | 'other'
const choices: Choice[] = ['stock', 'called', 'duplicate', 'other']
const chosen = ref<Choice>()
const typed = ref('')

const words = (choice: Choice) =>
  ({
    stock: () => t('office.businessCancel.reasons.stock'),
    called: () => t('office.businessCancel.reasons.called'),
    duplicate: () => t('office.businessCancel.reasons.duplicate'),
    other: () => t('office.businessCancel.reasons.other'),
  })[choice]()
const reason = computed(() => (chosen.value === 'other' ? typed.value.trim() : chosen.value ? words(chosen.value) : ''))

function open() {
  chosen.value = undefined
  typed.value = ''
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

async function choose(choice: Choice) {
  chosen.value = chosen.value === choice ? undefined : choice
  if (chosen.value === 'other') {
    await nextTick()
    field.value?.focus()
  }
}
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
    :error="error"
    :closes-on-confirm="false"
    @confirm="emit('cancel', reason)"
  >
    <p class="quiet-label mt-3">{{ t('office.businessCancel.reasonOptional') }}</p>
    <div class="mt-1 flex flex-wrap gap-2" data-vaul-no-drag>
      <button
        v-for="choice in choices"
        :key="choice"
        type="button"
        class="pressable min-h-11 rounded-lg px-3 font-semibold"
        :class="chosen === choice ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap'"
        :aria-pressed="chosen === choice"
        @click="choose(choice)"
      >
        {{ words(choice) }}
      </button>
    </div>
    <label v-if="chosen === 'other'" class="mt-3 block" data-vaul-no-drag>
      <span class="sr-only">{{ t('office.businessCancel.reasons.other') }}</span>
      <input ref="field" v-model="typed" class="h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base" maxlength="200" autocomplete="off" :placeholder="t('office.businessCancel.otherPlaceholder')" />
    </label>
  </ConfirmSheet>
</template>
