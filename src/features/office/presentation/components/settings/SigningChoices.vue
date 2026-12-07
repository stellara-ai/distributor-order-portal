<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { type Arrival, type SigningChoices, type SigningRules, signingRules } from '@core/signing'

import ToggleSwitch from '@/shared/ToggleSwitch.vue'
import InheritedChoice from './InheritedChoice.vue'
import ReasonsEditor from './ReasonsEditor.vue'
import SettingChoice from './SettingChoice.vue'
import { useArrivalOptions, useArrivalWords } from './signingWords'

/**
 * How a client's or one location's invoices are signed, where it differs from the level above
 * (the business for a client, the client for a location): the question before the signature, its
 * own reasons, and whether items are checked. Each is the level above's until changed, and can go
 * back to it; saved on tap.
 */
const props = defineProps<{ above: SigningRules; own: SigningChoices; disabled?: boolean }>()
const emit = defineEmits<{ change: [own: SigningChoices] }>()
const { t } = useI18n()
const arrivalWord = useArrivalWords()
const arrivalOptions = useArrivalOptions()

const inForce = computed(() => signingRules(props.above, props.own))
const options = computed(() => [{ value: 'above' as const, label: t('businessSettings.own.asBusiness', { value: arrivalWord(props.above.arrival) }) }, ...arrivalOptions.value])

/** The answers as they stand, with one changed; one put back to the level above's is left out. */
function changed<K extends keyof SigningChoices>(key: K, value: SigningChoices[K] | undefined): SigningChoices {
  const rest = { ...props.own }
  delete rest[key]
  return value === undefined ? rest : { ...rest, [key]: value }
}
const chooseArrival = (value: Arrival | 'above') => emit('change', changed('arrival', value === 'above' ? undefined : value))
</script>

<template>
  <div :class="{ 'pointer-events-none opacity-60': disabled }">
    <div class="py-2">
      <p class="font-semibold">{{ t('signingSettings.question') }}</p>
      <p class="mb-1.5 text-sm text-muted">{{ t('signingSettings.questionHint') }}</p>
      <SettingChoice :label="t('signingSettings.question')" :options="options" :value="own.arrival ?? 'above'" @choose="chooseArrival" />
    </div>
    <div v-if="inForce.arrival === 'reasons'" class="py-2">
      <ToggleSwitch flush :label="t('signingSettings.ownList')" :hint="t('signingSettings.ownListHint')" :on="own.reasons !== undefined" @flip="emit('change', changed('reasons', own.reasons === undefined ? [...above.reasons] : undefined))" />
      <ReasonsEditor kinds :empty="t('signingSettings.noReasons')" v-if="own.reasons !== undefined" class="mt-2" :reasons="own.reasons" :label="t('signingSettings.reasons')" :disabled="disabled" @save="emit('change', changed('reasons', $event))" />
      <p v-else class="mt-1 text-sm text-muted [overflow-wrap:anywhere]">{{ above.reasons.length > 0 ? above.reasons.map(({ name }) => name).join(t('order.summary.separator')) : t('signingSettings.noReasons') }}</p>
    </div>
    <InheritedChoice
      v-if="inForce.arrival !== 'none'"
      :label="t('signingSettings.checkItems')"
      :hint="t('signingSettings.checkItemsHint')"
      :business="above.checkItems"
      :value="own.checkItems ?? null"
      @choose="emit('change', changed('checkItems', $event ?? undefined))"
    />
  </div>
</template>
