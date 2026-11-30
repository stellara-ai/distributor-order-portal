<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import SettingChoice from '../settings/SettingChoice.vue'

/**
 * Which price list a client orders at, or a location: its own, or (for a location) the client's.
 * Says that a change reaches new orders only.
 */
defineProps<{ lists: { id: string; name: string }[]; value: string | null; forLocation?: boolean }>()
const emit = defineEmits<{ choose: [listId: string | null] }>()
const { t } = useI18n()
</script>

<template>
  <div>
    <p class="mb-1 font-semibold">{{ t('businessSettings.prices.list') }}</p>
    <SettingChoice
      :label="t('businessSettings.prices.list')"
      :options="[...(forLocation ? [{ value: '', label: t('businessSettings.prices.clientsList') }] : []), ...lists.map((list) => ({ value: list.id, label: list.name }))]"
      :value="value ?? ''"
      @choose="emit('choose', $event || null)"
    />
    <p class="mt-1 text-sm text-muted">{{ t('businessSettings.prices.newOrdersOnly') }}</p>
  </div>
</template>
