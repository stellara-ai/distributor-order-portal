<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import SettingChoice from './SettingChoice.vue'

/**
 * A setting a client or a location may answer for itself: as the business says (which it names),
 * yes, or no. Saves on tap, as every setting does.
 */
defineProps<{ label: string; hint?: string; business: boolean; value: boolean | null; disabled?: boolean }>()
const emit = defineEmits<{ choose: [value: boolean | null] }>()
const { t } = useI18n()
const toValue = (choice: string) => (choice === 'yes' ? true : choice === 'no' ? false : null)
</script>

<template>
  <div class="py-2" :class="{ 'pointer-events-none opacity-60': disabled }">
    <p class="font-semibold [overflow-wrap:anywhere]">{{ label }}</p>
    <p v-if="hint" class="mb-1.5 text-sm text-muted [overflow-wrap:anywhere]">{{ hint }}</p>
    <SettingChoice
      :label="label"
      :options="[
        { value: 'business', label: t('businessSettings.own.asBusiness', { value: business ? t('businessSettings.own.yes') : t('businessSettings.own.no') }) },
        { value: 'yes', label: t('businessSettings.own.yes') },
        { value: 'no', label: t('businessSettings.own.no') },
      ]"
      :value="value === null ? 'business' : value ? 'yes' : 'no'"
      @choose="emit('choose', toValue($event))"
    />
  </div>
</template>
