<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { termsChoices } from '@core/payments'
import SettingChoice from '../settings/SettingChoice.vue'
import { useTermsWord } from '../settings/termsWord'

/** A client's payment terms: the business's (which it names), or its own. Emits the choice; the view asks before saving. */
defineProps<{ business: number; value: number | null; disabled?: boolean }>()
const emit = defineEmits<{ choose: [days: number | null] }>()
const { t } = useI18n()
const termsWord = useTermsWord()
const options = computed(() => termsChoices.map((days) => ({ value: String(days), label: termsWord(days) })))
</script>

<template>
  <div class="py-3" :class="{ 'pointer-events-none opacity-60': disabled }">
    <p class="font-semibold">{{ t('office.clientMoney.terms') }}</p>
    <p class="mb-1.5 text-sm text-muted">{{ t('office.clientMoney.termsHint') }}</p>
    <SettingChoice
      :label="t('office.clientMoney.terms')"
      :options="[{ value: 'business', label: t('businessSettings.own.asBusiness', { value: termsWord(business) }) }, ...options]"
      :value="value === null ? 'business' : String(value)"
      @choose="emit('choose', $event === 'business' ? null : Number($event))"
    />
  </div>
</template>
