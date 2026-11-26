<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { SettingKey } from '@core/settings'
import type { SettingEdit } from '../../../model/settings'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'
import SettingText from './SettingText.vue'

/** Who the business is: as it appears on invoices, on the sign-in page and to its clients. */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()

const text = (key: SettingKey) => (typeof props.get(key) === 'string' ? (props.get(key) as string) : '')
const address = computed(() => (Array.isArray(props.get('business.address')) ? (props.get('business.address') as string[]) : []))

/** Up to four lines; an emptied line drops out. */
function saveAddress(index: number, line: string) {
  const lines = [...address.value]
  lines[index] = line
  emit('save', [{ key: 'business.address', value: lines.map((part) => part.trim()).filter(Boolean) }])
}

const language = computed(() => (props.get('business.documentLanguage') === 'es' ? 'es' : 'en'))
const zones = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Puerto_Rico']
</script>

<template>
  <div class="divide-y divide-line">
    <SettingRow :label="t('businessSettings.business.name')" for-id="business-name" :saved="saved === 'business.name'" :error="errors['business.name']">
      <SettingText id="business-name" :value="text('business.name')" @save="emit('save', [{ key: 'business.name', value: $event }])" />
    </SettingRow>
    <SettingRow :label="t('businessSettings.business.address')" :hint="t('businessSettings.business.addressHint')" :saved="saved === 'business.address'" :error="errors['business.address']">
      <div class="space-y-2">
        <SettingText
          v-for="index in Math.min(address.length + 1, 4)"
          :id="`business-address-${index}`"
          :key="index"
          :value="address[index - 1] ?? ''"
          :placeholder="index === 1 ? t('businessSettings.business.street') : t('businessSettings.business.cityLine')"
          @save="saveAddress(index - 1, $event)"
        />
      </div>
    </SettingRow>
    <SettingRow :label="t('businessSettings.business.phone')" for-id="business-phone" :saved="saved === 'business.phone'" :error="errors['business.phone']">
      <SettingText id="business-phone" type="tel" inputmode="tel" :value="text('business.phone')" @save="emit('save', [{ key: 'business.phone', value: $event }])" />
    </SettingRow>
    <SettingRow :label="t('businessSettings.business.email')" for-id="business-email" :saved="saved === 'business.email'" :error="errors['business.email']">
      <SettingText id="business-email" type="email" inputmode="email" :value="text('business.email')" @save="emit('save', [{ key: 'business.email', value: $event }])" />
    </SettingRow>
    <SettingRow :label="t('businessSettings.business.timeZone')" for-id="business-zone" :saved="saved === 'business.timeZone'">
      <select
        id="business-zone"
        class="h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base"
        :value="text('business.timeZone')"
        @change="emit('save', [{ key: 'business.timeZone', value: ($event.target as HTMLSelectElement).value }])"
      >
        <option v-for="zone in zones" :key="zone" :value="zone">{{ zone.replace('America/', '').replace('_', ' ') }}</option>
      </select>
    </SettingRow>
    <SettingRow :label="t('businessSettings.business.language')" :hint="t('businessSettings.business.languageHint')" :saved="saved === 'business.documentLanguage'">
      <SettingChoice
        :label="t('businessSettings.business.language')"
        :options="[{ value: 'en', label: 'English' }, { value: 'es', label: 'Español' }]"
        :value="language"
        @choose="emit('save', [{ key: 'business.documentLanguage', value: $event }])"
      />
    </SettingRow>
  </div>
</template>
