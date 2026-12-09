<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { type CustomerFeature, featureDefaults } from '@core/customerFeatures'
import type { SettingKey } from '@core/settings'
import type { SettingEdit } from '../../../model/settings'
import SettingSwitchRow from './SettingSwitchRow.vue'
import { useFeatureWords } from './featureWords'

/**
 * Business → Orders, what customers can use beyond placing an order (owner, 2026-12-09): each with a
 * line saying what the customer sees. Days on a favorite show only while favorites are on; sending on
 * its own only while days are on. Each not yet set is its default (sending on its own is off).
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()
const words = useFeatureWords()

const on = (feature: CustomerFeature) => (props.get(`customers.${feature}` as SettingKey) as boolean | undefined) ?? featureDefaults[feature]
const shown = computed<CustomerFeature[]>(() => [
  'favorites',
  'reminders',
  ...(on('favorites') ? (['schedules', ...(on('schedules') ? (['autoSend'] as const) : []), 'suggestFavorites'] as const) : []),
  'pictureView',
])
const photosOff = computed(() => props.get('brand.productPhotos') === false)
const hint = (feature: CustomerFeature) => (feature === 'pictureView' && photosOff.value ? `${words.hint(feature)} ${t('businessSettings.customerFeatures.pictureViewNeedsPhotos')}` : words.hint(feature))
</script>

<template>
  <h3 class="quiet-label mt-6 mb-1">{{ t('businessSettings.customerFeatures.title') }}</h3>
  <p class="mb-1 text-sm text-muted">{{ t('businessSettings.customerFeatures.intro') }}</p>
  <div class="divide-y divide-line">
    <SettingSwitchRow
      v-for="feature in shown"
      :key="feature"
      :label="words.label(feature)"
      :hint="hint(feature)"
      :on="on(feature)"
      :saved="saved === `customers.${feature}`"
      :error="errors[`customers.${feature}` as SettingKey]"
      @flip="emit('save', [{ key: `customers.${feature}` as SettingKey, value: !on(feature) }])"
    />
  </div>
</template>
