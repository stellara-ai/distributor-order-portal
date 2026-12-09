<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { SettingKey } from '@core/settings'
import type { SettingEdit } from '../../../model/settings'
import { shownReasons, useUsualActionReasons } from '../usualActionReasons'
import ReasonsEditor from './ReasonsEditor.vue'
import SettingRow from './SettingRow.vue'
import SettingSwitchRow from './SettingSwitchRow.vue'
import SettingText from './SettingText.vue'
import CustomerFeatureSettings from './CustomerFeatureSettings.vue'

/**
 * The number the next order takes, never back over one already used (the server checks; owner,
 * 2026-12-06). Then the business's reasons to cancel an order, Other always last, and whether Other must say why
 * (owner, 2026-12-06). A list not yet set shows the app's usual one. Then what customers can use.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()

const usual = useUsualActionReasons(t)
const reasons = computed(() => shownReasons(props.get('reasons.cancel'), usual.cancel))
const nextNumber = computed(() => (typeof props.get('orders.nextNumber') === 'number' ? String(props.get('orders.nextNumber')) : ''))
const needsWords = () => props.get('reasons.cancelOtherWords') === true
</script>

<template>
  <div class="divide-y divide-line">
    <SettingRow
      :label="t('businessSettings.orders.nextNumber')"
      :hint="t('businessSettings.orders.nextNumberHint')"
      for-id="order-next"
      :saved="saved === 'orders.nextNumber'"
      :error="errors['orders.nextNumber']"
    >
      <SettingText id="order-next" class="max-w-48" inputmode="numeric" :value="nextNumber" @save="emit('save', [{ key: 'orders.nextNumber', value: Number($event) }])" />
    </SettingRow>
    <SettingRow :label="t('businessSettings.orders.cancelReasons')" :hint="t('businessSettings.reasons.hint')" :saved="saved === 'reasons.cancel'" :error="errors['reasons.cancel']">
      <ReasonsEditor
        :reasons="reasons"
        :label="t('businessSettings.orders.cancelReasons')"
        :empty="t('businessSettings.reasons.onlyOther')"
        @save="emit('save', [{ key: 'reasons.cancel', value: $event.map((reason) => reason.name) }])"
      />
    </SettingRow>
    <SettingSwitchRow
      :label="t('businessSettings.reasons.otherWords')"
      :hint="t('businessSettings.reasons.otherWordsHint')"
      :on="needsWords()"
      :saved="saved === 'reasons.cancelOtherWords'"
      :error="errors['reasons.cancelOtherWords']"
      @flip="emit('save', [{ key: 'reasons.cancelOtherWords', value: !needsWords() }])"
    />
  </div>
  <CustomerFeatureSettings :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" />
</template>
