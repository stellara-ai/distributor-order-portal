<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'
import { type DeliveryPeriod, deliveryPeriods, type DeliveryTimeSetting, type OfferedRange, rangesToFix } from '@core/delivery'

import { useDeliveryTime } from '@/shared/deliveryTime'
import TimeRangeSetting from './TimeRangeSetting.vue'

/** The office's delivery times, edited here and saved whole. */
const props = defineProps<{ setting: DeliveryTimeSetting; saving: boolean; saved: boolean; failed: boolean; online: boolean }>()
const emit = defineEmits<{ save: [setting: DeliveryTimeSetting] }>()

const { t } = useI18n()
const { periodLabel } = useDeliveryTime()

const edited = ref<DeliveryTimeSetting>(props.setting)
const changed = computed(() => JSON.stringify(edited.value) !== JSON.stringify(props.setting))
// A newer copy from the server replaces what is shown, never what is being edited.
watch(
  () => props.setting,
  (now, before) => {
    if (JSON.stringify(edited.value) === JSON.stringify(before)) edited.value = now
  },
)

const toFix = computed(() => rangesToFix(edited.value))
const nothingOn = computed(() => !edited.value.exact.offered && deliveryPeriods.every((period) => !edited.value.periods[period].offered))

function setPeriod(period: DeliveryPeriod, range: OfferedRange) {
  edited.value = { ...edited.value, periods: { ...edited.value.periods, [period]: range } }
}
</script>

<template>
  <form @submit.prevent="emit('save', edited)">
    <p class="text-muted">{{ t('office.deliveryTimes.intro') }}</p>
    <div class="mt-3 border-t border-line">
      <TimeRangeSetting
        v-for="period in deliveryPeriods"
        :key="period"
        :label="periodLabel(period)"
        :range="edited.periods[period]"
        :broken="toFix.includes(period)"
        @change="setPeriod(period, $event)"
      />
      <TimeRangeSetting
        :label="t('deliveryTime.exact')"
        :hint="t('office.deliveryTimes.exactHint')"
        :range="edited.exact"
        :broken="toFix.includes('exact')"
        @change="edited = { ...edited, exact: $event }"
      />
    </div>
    <p v-if="nothingOn" class="mt-3 text-sm text-muted">{{ t('office.deliveryTimes.none') }}</p>
    <AsyncButton
      type="submit"
      class="raised pressable mt-5 min-h-13 w-full rounded-lg bg-brand px-5 text-base font-normal hc:font-semibold text-on-brand active:bg-brand-press disabled:bg-well disabled:text-faint"
      :busy="saving"
      :disabled="!changed || toFix.length > 0 || !online"
      :label="t('office.deliveryTimes.save')"
      :busy-label="t('office.deliveryTimes.saving')"
    />
    <p class="mt-3 min-h-6 text-sm font-semibold" role="status">
      <span v-if="failed && changed" class="text-problem">{{ t('office.deliveryTimes.failed') }}</span>
      <span v-else-if="saved && !changed" class="text-ok">{{ t('office.deliveryTimes.saved') }}</span>
    </p>
  </form>
</template>
