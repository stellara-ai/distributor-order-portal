<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import type { SettingKey } from '@core/settings'
import AppIcon from '@/shared/AppIcon.vue'
import type { SettingEdit } from '../../../model/settings'
import SettingRow from './SettingRow.vue'
import SettingText from './SettingText.vue'

/** When the business delivers: the days, the latest time to order for the next one, and the times a client may ask for. */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t, locale } = useI18n()

const days = computed(() => (Array.isArray(props.get('deliveries.weekdays')) ? (props.get('deliveries.weekdays') as number[]) : []))
/** Monday first, as a week is read; named in the person's language. */
const week = computed(() =>
  [1, 2, 3, 4, 5, 6, 0].map((day) => ({ day, name: new Intl.DateTimeFormat(locale.value, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 10, 22 + day))) })),
)

function toggle(day: number) {
  const next = days.value.includes(day) ? days.value.filter((item) => item !== day) : [...days.value, day].sort()
  emit('save', [{ key: 'deliveries.weekdays', value: next }])
}
const cutoff = computed(() => (typeof props.get('deliveries.cutoff') === 'string' ? (props.get('deliveries.cutoff') as string) : ''))
</script>

<template>
  <div class="divide-y divide-line">
    <SettingRow :label="t('businessSettings.deliveries.days')" :saved="saved === 'deliveries.weekdays'" :error="errors['deliveries.weekdays']">
      <div class="flex flex-wrap gap-2" role="group" :aria-label="t('businessSettings.deliveries.days')">
        <button
          v-for="{ day, name } in week"
          :key="day"
          type="button"
          class="pressable min-h-11 min-w-14 rounded-lg px-3 font-semibold capitalize"
          :class="days.includes(day) ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap'"
          :aria-pressed="days.includes(day)"
          @click="toggle(day)"
        >
          {{ name }}
        </button>
      </div>
    </SettingRow>
    <SettingRow :label="t('businessSettings.deliveries.cutoff')" :hint="t('businessSettings.deliveries.cutoffHint')" for-id="delivery-cutoff" :saved="saved === 'deliveries.cutoff'" :error="errors['deliveries.cutoff']">
      <SettingText id="delivery-cutoff" type="time" class="max-w-40" :value="cutoff" @save="emit('save', [{ key: 'deliveries.cutoff', value: $event }])" />
    </SettingRow>
    <SettingRow :label="t('businessSettings.deliveries.times')" :hint="t('businessSettings.deliveries.timesHint')">
      <RouterLink :to="{ name: 'office-delivery-times' }" class="raised pressable flex min-h-12 items-center justify-between gap-2 rounded-lg border border-key-edge bg-key px-4 font-semibold active:bg-tap">
        <span>{{ t('businessSettings.deliveries.timesOpen') }}</span>
        <AppIcon name="chevron-right" :size="20" class="text-muted" />
      </RouterLink>
    </SettingRow>
  </div>
</template>
