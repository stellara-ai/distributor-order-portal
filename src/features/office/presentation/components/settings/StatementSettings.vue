<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { statementAttachments, statementGroupings, statementIncludes, statementSendings, type StatementCopies, usualStatementCopies } from '@core/payments'
import type { SettingKey } from '@core/settings'
import type { SettingEdit } from '../../../model/settings'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'
import SettingSwitchRow from './SettingSwitchRow.vue'
import SettingText from './SettingText.vue'

/**
 * Business → Payments, its statements (payments-spec.md, section 7): the day of the month they are
 * prepared (or only on request), whether a person sends them or they go at once, what they list, one
 * per client or per location, what the email carries, and who gets a copy: the business's email, its
 * accountant, office people chosen. Sending at once asks first.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>>; /** The office's people, who may be sent copies. */ people: { id: string; name: string }[] }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()

const days = Array.from({ length: 28 }, (_, index) => index + 1)
const day = computed(() => props.get('statements.day') ?? 1)
const copies = computed<StatementCopies>(() => (props.get('statements.copyTo') as StatementCopies | undefined) ?? usualStatementCopies)
const accountant = computed(() => (typeof props.get('accountant.email') === 'string' ? (props.get('accountant.email') as string) : ''))
const saveCopies = (change: Partial<StatementCopies>) => emit('save', [{ key: 'statements.copyTo', value: { ...copies.value, ...change } }])
const flipPerson = (id: string) => saveCopies({ people: copies.value.people.includes(id) ? copies.value.people.filter((each) => each !== id) : [...copies.value.people, id] })

const sendingWords = { review: () => t('businessSettings.statements.review'), automatic: () => t('businessSettings.statements.automatic') }
const includesWords = { owed: () => t('businessSettings.statements.allOwed'), month: () => t('businessSettings.statements.lastMonth') }
const groupingWords = { client: () => t('businessSettings.statements.perClient'), location: () => t('businessSettings.statements.perLocation') }
const attachWords = { pdf: () => t('businessSettings.statements.pdfOnly'), both: () => t('businessSettings.statements.pdfAndSheet') }
const options = <T extends string>(values: readonly T[], words: Record<T, () => string>) => values.map((value) => ({ value, label: words[value]() }))
</script>

<template>
  <h3 class="quiet-label mt-6 mb-1">{{ t('businessSettings.statements.title') }}</h3>
  <div class="divide-y divide-line">
    <SettingRow :label="t('businessSettings.statements.day')" :hint="t('businessSettings.statements.dayHint')" for-id="statements-day" :saved="saved === 'statements.day'" :error="errors['statements.day']">
      <select
        id="statements-day"
        class="h-12 w-full ui-field px-3 text-base"
        :value="String(day)"
        @change="emit('save', [{ key: 'statements.day', value: ($event.target as HTMLSelectElement).value === 'off' ? 'off' : Number(($event.target as HTMLSelectElement).value) }])"
      >
        <option v-for="each in days" :key="each" :value="String(each)">{{ t('businessSettings.statements.dayOf', { n: each }) }}</option>
        <option value="off">{{ t('businessSettings.statements.onRequest') }}</option>
      </select>
    </SettingRow>
    <SettingRow :label="t('businessSettings.statements.sending')" :hint="t('businessSettings.statements.sendingHint')" :saved="saved === 'statements.sending'" :error="errors['statements.sending']">
      <SettingChoice :label="t('businessSettings.statements.sending')" :options="options(statementSendings, sendingWords)" :value="(get('statements.sending') as string) ?? 'review'" @choose="emit('save', [{ key: 'statements.sending', value: $event }])" />
    </SettingRow>
    <SettingRow :label="t('businessSettings.statements.includes')" :hint="t('businessSettings.statements.includesHint')" :saved="saved === 'statements.includes'" :error="errors['statements.includes']">
      <SettingChoice :label="t('businessSettings.statements.includes')" :options="options(statementIncludes, includesWords)" :value="(get('statements.includes') as string) ?? 'owed'" @choose="emit('save', [{ key: 'statements.includes', value: $event }])" />
    </SettingRow>
    <SettingRow :label="t('businessSettings.statements.grouping')" :hint="t('businessSettings.statements.groupingHint')" :saved="saved === 'statements.grouping'" :error="errors['statements.grouping']">
      <SettingChoice :label="t('businessSettings.statements.grouping')" :options="options(statementGroupings, groupingWords)" :value="(get('statements.grouping') as string) ?? 'client'" @choose="emit('save', [{ key: 'statements.grouping', value: $event }])" />
    </SettingRow>
    <SettingRow :label="t('businessSettings.statements.attach')" :hint="t('businessSettings.statements.attachHint')" :saved="saved === 'statements.attach'" :error="errors['statements.attach']">
      <SettingChoice :label="t('businessSettings.statements.attach')" :options="options(statementAttachments, attachWords)" :value="(get('statements.attach') as string) ?? 'both'" @choose="emit('save', [{ key: 'statements.attach', value: $event }])" />
    </SettingRow>
  </div>

  <h3 class="quiet-label mt-6 mb-1">{{ t('businessSettings.statements.copies') }}</h3>
  <p class="mb-1 text-sm text-muted">{{ t('businessSettings.statements.copiesHint') }}</p>
  <div class="divide-y divide-line">
    <SettingSwitchRow :label="t('businessSettings.statements.copyBusiness')" :on="copies.business" :saved="saved === 'statements.copyTo'" :error="errors['statements.copyTo']" @flip="saveCopies({ business: !copies.business })" />
    <SettingSwitchRow :label="t('businessSettings.statements.copyAccountant')" :on="copies.accountant" @flip="saveCopies({ accountant: !copies.accountant })" />
    <SettingRow v-if="copies.accountant" :label="t('businessSettings.statements.accountantEmail')" for-id="accountant-email" :saved="saved === 'accountant.email'" :error="errors['accountant.email']">
      <SettingText id="accountant-email" type="email" inputmode="email" :value="accountant" @save="emit('save', [{ key: 'accountant.email', value: $event.trim() === '' ? null : $event.trim() }])" />
    </SettingRow>
    <SettingRow v-if="people.length > 0" :label="t('businessSettings.statements.copyPeople')">
      <div class="flex flex-wrap gap-2" role="group" :aria-label="t('businessSettings.statements.copyPeople')">
        <button
          v-for="person in people"
          :key="person.id"
          type="button"
          class="pressable min-h-11 max-w-full rounded-lg px-3 font-semibold [overflow-wrap:anywhere]"
          :class="copies.people.includes(person.id) ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap'"
          :aria-pressed="copies.people.includes(person.id)"
          @click="flipPerson(person.id)"
        >
          {{ person.name }}
        </button>
      </div>
    </SettingRow>
  </div>
</template>
