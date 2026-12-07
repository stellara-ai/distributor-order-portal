<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { SettingKey } from '@core/settings'
import { type Arrival, type Reason, signingRules } from '@core/signing'
import type { SettingEdit } from '../../../model/settings'
import ReasonsEditor from './ReasonsEditor.vue'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'
import SettingSwitchRow from './SettingSwitchRow.vue'
import { useArrivalOptions } from './signingWords'

/**
 * How invoices are signed (owner, 2026-12-06): whether customers sign on their own device; what is
 * asked before the signature (the set answers, the business's own reasons, or nothing); whether
 * items are checked one by one; and whether a line not ticked says what happened. A client or a
 * location may answer the first three otherwise on its page.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()
const arrivalOptions = useArrivalOptions()

const rules = computed(() =>
  signingRules({
    ...(typeof props.get('signing.arrival') === 'string' ? { arrival: props.get('signing.arrival') as Arrival } : {}),
    ...(Array.isArray(props.get('signing.reasons')) ? { reasons: props.get('signing.reasons') as Reason[] } : {}),
    ...(typeof props.get('signing.checkItems') === 'boolean' ? { checkItems: props.get('signing.checkItems') as boolean } : {}),
    ...(typeof props.get('signing.problemTypes') === 'boolean' ? { problemTypes: props.get('signing.problemTypes') as boolean } : {}),
  }),
)
const clientSigns = () => props.get('signing.clientSigns') !== false
</script>

<template>
  <div class="divide-y divide-line">
    <SettingSwitchRow
      :label="t('businessSettings.own.clientSigns')"
      :hint="t('businessSettings.switches.clientSignsHint')"
      :on="clientSigns()"
      :saved="saved === 'signing.clientSigns'"
      :error="errors['signing.clientSigns']"
      @flip="emit('save', [{ key: 'signing.clientSigns', value: !clientSigns() }])"
    />
    <SettingRow :label="t('signingSettings.question')" :hint="t('signingSettings.questionHint')" :saved="saved === 'signing.arrival'" :error="errors['signing.arrival']">
      <SettingChoice :label="t('signingSettings.question')" :options="arrivalOptions" :value="rules.arrival" @choose="emit('save', [{ key: 'signing.arrival', value: $event }])" />
    </SettingRow>
    <SettingRow v-if="rules.arrival === 'reasons'" follow-up :label="t('signingSettings.reasons')" :hint="t('signingSettings.reasonsHint')" :saved="saved === 'signing.reasons'" :error="errors['signing.reasons']">
      <ReasonsEditor kinds :empty="t('signingSettings.noReasons')" :reasons="rules.reasons" :label="t('signingSettings.reasons')" @save="emit('save', [{ key: 'signing.reasons', value: $event }])" />
    </SettingRow>
    <SettingSwitchRow
      v-if="rules.arrival !== 'none'"
      :label="t('signingSettings.checkItems')"
      :hint="t('signingSettings.checkItemsHint')"
      :on="rules.checkItems"
      :saved="saved === 'signing.checkItems'"
      :error="errors['signing.checkItems']"
      @flip="emit('save', [{ key: 'signing.checkItems', value: !rules.checkItems }])"
    />
    <SettingSwitchRow
      v-if="rules.arrival !== 'none' && rules.checkItems"
      :label="t('signingSettings.problemTypes')"
      :hint="t('signingSettings.problemTypesHint')"
      :on="rules.problemTypes"
      :saved="saved === 'signing.problemTypes'"
      :error="errors['signing.problemTypes']"
      @flip="emit('save', [{ key: 'signing.problemTypes', value: !rules.problemTypes }])"
    />
  </div>
</template>
