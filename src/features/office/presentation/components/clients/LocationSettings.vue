<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { ClientSettings, LocationAnswers } from '@core/clientSettings'
import { type ChefEvent, chefEvents } from '@core/notifications'
import InheritedChoice from '../settings/InheritedChoice.vue'

/**
 * A location's own answers, each saved on tap: whether its people see the office's changes to
 * their orders, whether all of them are told of its orders or only the person who placed each,
 * whether whoever is named as the signer is told, and which customer notifications they may get. Each is the business's until
 * changed, and can go back to it.
 */
const props = defineProps<{ defaults: ClientSettings['defaults']; own: ClientSettings['locations'][number]; saving: boolean; error?: string }>()
const emit = defineEmits<{ change: [own: LocationAnswers] }>()
const { t } = useI18n()

const allowances = () => Object.fromEntries(chefEvents.map((event) => [event, props.own.allowances[event] ?? null])) as Record<ChefEvent, boolean | null>
/** The answers as they stand, with one changed. */
const answers = (change: Partial<LocationAnswers>): LocationAnswers => ({ seesChanges: props.own.seesChanges, everyone: props.own.everyone, tellSigner: props.own.tellSigner, allowances: allowances(), ...change })
const eventWords: Record<ChefEvent, () => string> = {
  order_confirmed: () => t('notifications.choices.events.order_confirmed'),
  order_changed_by_office: () => t('notifications.choices.events.order_changed_by_office'),
  delivery_moved: () => t('notifications.choices.events.delivery_moved'),
  order_delivered: () => t('notifications.choices.events.order_delivered'),
  cancel_answered: () => t('notifications.choices.events.cancel_answered'),
  invoice_corrected: () => t('notifications.choices.events.invoice_corrected'),
}
</script>

<template>
  <section class="space-y-1 border-t border-line pt-3">
    <h3 class="quiet-label">{{ t('businessSettings.own.locationTitle') }}</h3>
    <InheritedChoice
      :label="t('businessSettings.own.seesChanges')"
      :hint="t('businessSettings.own.seesChangesHint')"
      :business="defaults.seesChanges"
      :value="own.seesChanges"
      :disabled="saving"
      @choose="emit('change', answers({ seesChanges: $event }))"
    />
    <InheritedChoice
      :label="t('businessSettings.own.everyone')"
      :hint="t('businessSettings.own.everyoneHint')"
      :business="defaults.everyone"
      :value="own.everyone"
      :disabled="saving"
      @choose="emit('change', answers({ everyone: $event }))"
    />
    <InheritedChoice
      :label="t('businessSettings.own.tellSigner')"
      :hint="t('businessSettings.own.tellSignerHint')"
      :business="defaults.tellSigner"
      :value="own.tellSigner"
      :disabled="saving"
      @choose="emit('change', answers({ tellSigner: $event }))"
    />
    <p class="pt-2 font-semibold">{{ t('businessSettings.own.notifications') }}</p>
    <p class="text-sm text-muted">{{ t('businessSettings.own.notificationsHint') }}</p>
    <InheritedChoice
      v-for="event in chefEvents"
      :key="event"
      :label="eventWords[event]()"
      :business="defaults.allowances[event]"
      :value="own.allowances[event] ?? null"
      :disabled="saving"
      @choose="emit('change', answers({ allowances: { ...allowances(), [event]: $event } }))"
    />
    <p v-if="error" class="text-sm font-semibold text-problem" role="alert">{{ error }}</p>
  </section>
</template>
