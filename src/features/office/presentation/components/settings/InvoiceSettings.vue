<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { SettingKey } from '@core/settings'
import type { SettingEdit } from '../../../model/settings'
import { useUsualActionReasons } from '../usualActionReasons'
import ReasonsEditor from './ReasonsEditor.vue'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'
import SettingSwitchRow from './SettingSwitchRow.vue'
import SettingText from './SettingText.vue'

/**
 * How invoices are numbered, how long Invoice can be taken back, the wording the law may ask for,
 * and how a wrong one is put right. Anything about numbering or money asks before it is saved.
 * Then the business's reasons to cancel an order and to void or revise an invoice, Other always last,
 * and whether Other must say why (owner, 2026-12-06). A list not yet set shows the app's usual one.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; shown: (key: SettingKey) => boolean; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()

const save = (key: SettingKey, value: unknown) => emit('save', [{ key, value }])
const numbering = computed(() => props.get('invoices.numbering') as 'shared' | 'per_client')
const firstNumber = computed(() => (typeof props.get('invoices.firstNumber') === 'number' ? String(props.get('invoices.firstNumber')) : ''))
const wait = computed(() => props.get('invoices.waitMinutes') as number)
const paca = computed(() => (typeof props.get('invoices.pacaNotice') === 'string' ? (props.get('invoices.pacaNotice') as string) : ''))
const correction = computed(() => props.get('invoices.correctionMethod') as 'void_and_replace' | 'revise' | 'ask')
const usual = useUsualActionReasons(t)
/** A list of reasons as the editor shows it: the business's, else the usual ones. */
const listOf = (key: 'reasons.cancel' | 'reasons.correction', fallback: () => string[]) =>
  computed(() => (Array.isArray(props.get(key)) ? (props.get(key) as string[]) : fallback()).map((name) => ({ name, needsLook: false })))
const cancelReasons = listOf('reasons.cancel', usual.cancel)
const correctionReasons = listOf('reasons.correction', usual.correction)
const saveList = (key: SettingKey, reasons: readonly { name: string }[]) => save(key, reasons.map((reason) => reason.name))
const waitOptions = computed(() => [0, 1, 2, 3, 4, 5].map((minutes) => ({ value: minutes, label: minutes === 0 ? t('businessSettings.invoices.noWait') : t('businessSettings.invoices.minutes', { n: minutes }) })))
</script>

<template>
  <div class="divide-y divide-line">
    <SettingRow :label="t('businessSettings.invoices.numbering')" :saved="saved === 'invoices.numbering'">
      <SettingChoice
        :label="t('businessSettings.invoices.numbering')"
        :options="[
          { value: 'shared', label: t('businessSettings.invoices.shared') },
          { value: 'per_client', label: t('businessSettings.invoices.perClient') },
        ]"
        :value="numbering"
        @choose="save('invoices.numbering', $event)"
      />
    </SettingRow>
    <SettingRow
      v-if="shown('invoices.firstNumber')"
      follow-up
      :label="t('businessSettings.invoices.firstNumber')"
      :hint="t('businessSettings.invoices.firstNumberHint')"
      for-id="invoice-first"
      :saved="saved === 'invoices.firstNumber'"
      :error="errors['invoices.firstNumber']"
    >
      <SettingText
        id="invoice-first"
        class="max-w-48"
        inputmode="numeric"
        :value="firstNumber"
        @save="save('invoices.firstNumber', Number($event))"
      />
    </SettingRow>
    <SettingRow v-if="shown('invoices.clientPrefix')" follow-up :label="t('businessSettings.invoices.prefixes')" :hint="t('businessSettings.invoices.prefixesHint')">
      <p class="pt-2 text-muted">{{ t('businessSettings.invoices.prefixesLater') }}</p>
    </SettingRow>
    <SettingRow :label="t('businessSettings.invoices.wait')" :hint="t('businessSettings.invoices.waitHint')" :saved="saved === 'invoices.waitMinutes'">
      <SettingChoice
        :label="t('businessSettings.invoices.wait')"
        :options="waitOptions"
        :value="wait"
        @choose="save('invoices.waitMinutes', $event)"
      />
    </SettingRow>
    <SettingRow :label="t('businessSettings.invoices.paca')" :hint="t('businessSettings.invoices.pacaHint')" for-id="invoice-paca" :saved="saved === 'invoices.pacaNotice'" :error="errors['invoices.pacaNotice']">
      <SettingText id="invoice-paca" multiline :value="paca" :placeholder="t('businessSettings.invoices.pacaPlaceholder')" @save="save('invoices.pacaNotice', $event)" />
    </SettingRow>
    <SettingRow :label="t('businessSettings.invoices.correction')" :hint="t('businessSettings.invoices.correctionHint')" :saved="saved === 'invoices.correctionMethod'">
      <SettingChoice
        :label="t('businessSettings.invoices.correction')"
        :options="[
          { value: 'void_and_replace', label: t('businessSettings.invoices.voidReplace') },
          { value: 'revise', label: t('businessSettings.invoices.revise') },
          { value: 'ask', label: t('businessSettings.invoices.ask') },
        ]"
        :value="correction"
        @choose="save('invoices.correctionMethod', $event)"
      />
    </SettingRow>
    <SettingRow :label="t('businessSettings.invoices.cancelReasons')" :hint="t('businessSettings.invoices.reasonsHint')" :saved="saved === 'reasons.cancel'" :error="errors['reasons.cancel']">
      <ReasonsEditor :reasons="cancelReasons" :label="t('businessSettings.invoices.cancelReasons')" :empty="t('businessSettings.invoices.onlyOther')" @save="saveList('reasons.cancel', $event)" />
    </SettingRow>
    <SettingSwitchRow
      :label="t('businessSettings.invoices.otherWords')"
      :hint="t('businessSettings.invoices.otherWordsHint')"
      :on="get('reasons.cancelOtherWords') === true"
      :saved="saved === 'reasons.cancelOtherWords'"
      :error="errors['reasons.cancelOtherWords']"
      @flip="save('reasons.cancelOtherWords', get('reasons.cancelOtherWords') !== true)"
    />
    <SettingRow :label="t('businessSettings.invoices.correctionReasons')" :hint="t('businessSettings.invoices.reasonsHint')" :saved="saved === 'reasons.correction'" :error="errors['reasons.correction']">
      <ReasonsEditor :reasons="correctionReasons" :label="t('businessSettings.invoices.correctionReasons')" :empty="t('businessSettings.invoices.onlyOther')" @save="saveList('reasons.correction', $event)" />
    </SettingRow>
    <SettingSwitchRow
      :label="t('businessSettings.invoices.otherWords')"
      :hint="t('businessSettings.invoices.otherWordsHint')"
      :on="get('reasons.correctionOtherWords') === true"
      :saved="saved === 'reasons.correctionOtherWords'"
      :error="errors['reasons.correctionOtherWords']"
      @flip="save('reasons.correctionOtherWords', get('reasons.correctionOtherWords') !== true)"
    />
  </div>
</template>
