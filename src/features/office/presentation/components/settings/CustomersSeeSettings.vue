<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { type ChefEvent, chefEvents } from '@core/notifications'
import type { SettingKey } from '@core/settings'
import type { SettingEdit } from '../../../model/settings'
import SettingSwitchRow from './SettingSwitchRow.vue'

/**
 * What customers see and hear of their orders, for every location until one answers for itself
 * (on its client's page): the office's changes in their history, everyone at a location told of
 * its orders, whether they see what they owe, and which customer notifications they may get. Each person still picks their own.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()

const seesChanges = () => props.get('history.clientSeesChanges') !== false
const everyone = () => props.get('notices.everyoneAtLocation') === true
const balances = () => props.get('payments.customersSee') === true
const allowances = computed(() => {
  const kept = (props.get('notices.allowances') ?? {}) as Partial<Record<ChefEvent, boolean>>
  return Object.fromEntries(chefEvents.map((event) => [event, kept[event] !== false])) as Record<ChefEvent, boolean>
})
const eventWords: Record<ChefEvent, () => string> = {
  order_confirmed: () => t('notifications.choices.events.order_confirmed'),
  order_changed_by_office: () => t('notifications.choices.events.order_changed_by_office'),
  delivery_moved: () => t('notifications.choices.events.delivery_moved'),
  order_delivered: () => t('notifications.choices.events.order_delivered'),
  cancel_answered: () => t('notifications.choices.events.cancel_answered'),
  invoice_corrected: () => t('notifications.choices.events.invoice_corrected'),
}
const flipEvent = (event: ChefEvent) => emit('save', [{ key: 'notices.allowances', value: { ...allowances.value, [event]: !allowances.value[event] } }])
</script>

<template>
  <div class="divide-y divide-line">
    <SettingSwitchRow
      :label="t('businessSettings.own.seesChanges')"
      :hint="t('businessSettings.switches.seesChangesHint')"
      :on="seesChanges()"
      :saved="saved === 'history.clientSeesChanges'"
      :error="errors['history.clientSeesChanges']"
      @flip="emit('save', [{ key: 'history.clientSeesChanges', value: !seesChanges() }])"
    />
    <SettingSwitchRow
      :label="t('businessSettings.switches.everyone')"
      :hint="t('businessSettings.own.everyoneHint')"
      :on="everyone()"
      :saved="saved === 'notices.everyoneAtLocation'"
      :error="errors['notices.everyoneAtLocation']"
      @flip="emit('save', [{ key: 'notices.everyoneAtLocation', value: !everyone() }])"
    />
    <SettingSwitchRow
      :label="t('businessSettings.own.balances')"
      :hint="t('businessSettings.own.balancesHint')"
      :on="balances()"
      :saved="saved === 'payments.customersSee'"
      :error="errors['payments.customersSee']"
      @flip="emit('save', [{ key: 'payments.customersSee', value: !balances() }])"
    />
    <section>
      <h3 class="px-4 pt-4 font-semibold">{{ t('businessSettings.own.notifications') }}</h3>
      <p class="px-4 text-sm text-muted">{{ t('businessSettings.own.notificationsHint') }}</p>
      <SettingSwitchRow v-for="event in chefEvents" :key="event" :label="eventWords[event]()" :on="allowances[event]" @flip="flipEvent(event)" />
      <p v-if="errors['notices.allowances']" class="px-4 pb-3 text-sm font-semibold text-problem" role="alert">{{ errors['notices.allowances'] }}</p>
      <p v-else-if="saved === 'notices.allowances'" class="ui-motion-enter px-4 pb-3 text-sm text-ok" role="status">{{ t('businessSettings.saved') }}</p>
    </section>
  </div>
</template>
