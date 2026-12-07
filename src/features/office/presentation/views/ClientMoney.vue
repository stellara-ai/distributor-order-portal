<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { RefusedError } from '@core/orderInput'
import { isTerms, type Terms } from '@core/payments'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { isNotAllowed } from '@/shared/notAllowed'
import { useRegion } from '@/shared/region'
import { useClientSettingsQuery } from '../../data/clientSettingsQueries'
import { useClientBalanceQuery, useSaveBillingContacts, useSaveClientPayments } from '../../data/queries'
import type { BillingContact, BillingContactDraft } from '../../model/payments'
import BillingContactSheet from '../components/clients/BillingContactSheet.vue'
import ClientBalanceCard from '../components/clients/ClientBalanceCard.vue'
import ClientTermsChoice from '../components/clients/ClientTermsChoice.vue'
import ConfirmChange from '../components/settings/ConfirmChange.vue'
import ClientStatements from './ClientStatements.vue'
import { useTermsWord } from '../components/settings/termsWord'

/**
 * A client's money on its page (payments-spec.md, section 7): its balance and aging, its own payment
 * terms, its statements, and its billing contacts, who get its statements and receipts. Terms move due dates, so they
 * ask first, as the business's do; contacts save as they are changed.
 */
const props = defineProps<{ clientId: string }>()
const { t } = useI18n()
const id = computed(() => props.clientId)
const balance = useClientBalanceQuery(id)
const { region, retry } = useRegion(balance)
const settings = useClientSettingsQuery(id)
const saveTerms = useSaveClientPayments(id)
const saveContacts = useSaveBillingContacts(id)
const contactSheet = useTemplateRef('contactSheet')
const confirm = useTemplateRef('confirm')
const termsWord = useTermsWord()
const termsError = ref<string>()
const contactError = ref<string>()

const terms = computed(() => settings.data.value && { business: settings.data.value.defaults.payments.terms, own: settings.data.value.client.payments.terms ?? null })
const contacts = computed(() => balance.data.value?.billingContacts ?? [])
const draftOf = ({ id: kept, name, email, receivesStatements, receivesReceipts }: BillingContact): BillingContactDraft => ({ id: kept, ...(name ? { name } : {}), email, receivesStatements, receivesReceipts })

/** The days chosen and waiting on "Save this change?"; null is the business's terms. */
const pendingTerms = ref<{ days: Terms | null }>()
const termsLabel = (days: number | null) => (days === null && terms.value ? t('businessSettings.own.asBusiness', { value: termsWord(terms.value.business) }) : termsWord(days ?? 0))
const confirmRows = computed(() =>
  pendingTerms.value && terms.value ? [{ label: t('office.clientMoney.terms'), from: termsLabel(terms.value.own), to: termsLabel(pendingTerms.value.days) }] : [],
)

function chooseTerms(days: number | null) {
  termsError.value = undefined
  if (days === terms.value?.own) return
  if (days === null || isTerms(days)) {
    pendingTerms.value = { days }
    confirm.value?.open()
  }
}
function saveChosenTerms() {
  const chosen = pendingTerms.value
  confirm.value?.close()
  if (!chosen) return
  saveTerms.mutate({ terms: chosen.days }, { onError: (failure) => (termsError.value = isNotAllowed(failure) ? t('common.notAllowed') : t('office.clientMoney.notSaved')) })
}

/** Sends the whole list with this one change; the sheet stays open on a failure. */
async function keep(list: BillingContactDraft[]) {
  contactError.value = undefined
  try {
    await saveContacts.mutateAsync(list)
    contactSheet.value?.close()
  } catch (failure) {
    const refusal = failure instanceof RefusedError ? failure.refusal : undefined
    contactError.value = isNotAllowed(failure) ? t('common.notAllowed') : refusal === 'invalid' ? t('office.clientMoney.emailTwice') : refusal === 'stale' ? t('office.clientMoney.stale') : t('office.clientMoney.notSaved')
  }
}
const saveContact = (contact: BillingContactDraft) =>
  void keep(contact.id ? contacts.value.map((each) => (each.id === contact.id ? contact : draftOf(each))) : [...contacts.value.map(draftOf), contact])
const removeContact = (removed: string) => void keep(contacts.value.filter((each) => each.id !== removed).map(draftOf))
const openContact = (contact?: BillingContact) => ((contactError.value = undefined), contactSheet.value?.open(contact))
const gets = ({ receivesStatements, receivesReceipts }: BillingContact) =>
  receivesStatements && receivesReceipts
    ? t('office.clientMoney.getsBoth')
    : receivesStatements
      ? t('office.clientMoney.getsStatements')
      : receivesReceipts
        ? t('office.clientMoney.getsReceipts')
        : t('office.clientMoney.getsNothing')
const row = 'pressable flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-well active:bg-tap'
</script>

<template>
  <h2 class="quiet-label mt-6 mb-2">{{ t('office.clientMoney.title') }}</h2>
  <section class="ui-card @container/money rounded-lg px-4 py-1">
    <AsyncRegion :region="region" shape="form" @retry="retry">
      <ClientBalanceCard v-if="balance.data.value" :balance="balance.data.value" />
    </AsyncRegion>
    <div v-if="terms" class="border-t border-line">
      <ClientTermsChoice :business="terms.business" :value="terms.own" :disabled="saveTerms.isPending.value" @choose="chooseTerms" />
      <p v-if="termsError" class="pb-2 text-sm font-semibold text-problem" role="alert">{{ termsError }}</p>
    </div>
  </section>

  <ClientStatements :client-id="clientId" />

  <h2 class="quiet-label mt-6 mb-0.5">{{ t('office.clientMoney.contacts') }}</h2>
  <p class="mb-2 text-sm text-muted">{{ t('office.clientMoney.contactsHint') }}</p>
  <p v-if="balance.data.value && contacts.length === 0" class="text-muted">{{ t('office.clientMoney.noContacts') }}</p>
  <ul v-else-if="contacts.length > 0" class="ui-card divide-y divide-line overflow-hidden rounded-lg">
    <li v-for="contact in contacts" :key="contact.id">
      <button type="button" :class="row" @click="openContact(contact)">
        <span class="min-w-0 flex-1">
          <span class="block font-semibold [overflow-wrap:anywhere]">{{ contact.name ?? contact.email }}</span>
          <span v-if="contact.name" class="block text-sm text-muted [overflow-wrap:anywhere]">{{ contact.email }}</span>
          <span class="block text-sm">{{ gets(contact) }}</span>
        </span>
        <AppIcon name="chevron-right" :size="18" class="shrink-0 text-muted" />
      </button>
    </li>
  </ul>
  <button
    v-if="balance.data.value"
    type="button"
    class="raised pressable mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-key-edge bg-key font-semibold active:bg-tap"
    @click="openContact()"
  >
    <AppIcon name="plus" :size="20" />{{ t('office.clientMoney.addContact') }}
  </button>

  <ConfirmChange ref="confirm" :rows="confirmRows" @save="saveChosenTerms" @keep="pendingTerms = undefined" />
  <BillingContactSheet ref="contactSheet" :saving="saveContacts.isPending.value" :error="contactError" @save="saveContact" @remove="removeContact" />
</template>
