<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import type { PersonChannel } from '@core/notifications'
import { RefusedError } from '@core/orderInput'
import AsyncButton from '@/shared/AsyncButton.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { isNotAllowed } from '@/shared/notAllowed'
import { useRegion } from '@/shared/region'
import { useClientChange, useClientQuery } from '../../data/queries'
import type { ClientChange, PersonRoleChoice } from '../../model/clients'
import PersonForm from '../components/clients/PersonForm.vue'
import OfficeLayout from './OfficeLayout.vue'
import { usePersonRoles } from './usePersonRoles'

/**
 * One of a client's people on a page of its own: name, phone, the locations they order for, their
 * role there, and how they are told (Save in the bar); a new one at "new", who can sign in at once.
 * Removing is at the foot, in red, with a second tap. Back to the client with the person chosen.
 */
const props = defineProps<{ clientId: string; personId: string }>()
const { t } = useI18n()
const router = useRouter()
const detail = useClientQuery(computed(() => props.clientId))
const { region, retry } = useRegion(detail)
const change = useClientChange()
const personRoles = usePersonRoles()
const error = ref<string>()

const data = computed(() => detail.data.value)
const isNew = computed(() => props.personId === 'new')
const person = computed(() => (isNew.value ? undefined : data.value?.people.find((item) => item.id === props.personId)))
const places = computed(() => (data.value?.locations ?? []).map(({ id, name }) => ({ id, name })))
const back = computed(() => ({ name: 'office-client', params: { clientId: props.clientId }, query: person.value ? { chosen: person.value.id } : {} }))
const saving = computed(() => change.isPending.value || personRoles.saving.value)

/** Saves the person, then their roles; back to the client, a new one announced there with the way to sign in. */
async function save(clientChange: ClientChange, roles: PersonRoleChoice) {
  error.value = undefined
  try {
    const id = await change.mutateAsync(clientChange)
    if (clientChange.kind === 'invite' && id) await personRoles.apply(id, roles, clientChange)
    if (clientChange.kind === 'person' && !clientChange.remove) await personRoles.apply(clientChange.id, roles, clientChange, person.value)
    const added = clientChange.kind === 'invite' ? id : undefined
    await router.replace({ name: 'office-client', params: { clientId: props.clientId }, query: added ? { added } : clientChange.kind === 'person' && !clientChange.remove ? { chosen: clientChange.id } : {} })
  } catch (failure) {
    const refusal = failure instanceof RefusedError ? failure.refusal : undefined
    error.value = isNotAllowed(failure) ? t('common.notAllowed') : refusal === 'last_manager' ? t('businessSettings.roles.lastManager') : refusal === 'invalid' && clientChange.kind === 'invite' ? t('businessSettings.clients.already') : t('businessSettings.clients.notSaved')
  }
}
function invite(values: { name: string; email: string; phone: string; language: 'en' | 'es'; all: boolean; locations: string[]; channels: PersonChannel[] }, roles: PersonRoleChoice) {
  void save({ kind: 'invite', clientId: props.clientId, ...values }, roles)
}
const title = computed(() => (isNew.value ? t('businessSettings.clients.personNew') : (person.value?.name ?? t('businessSettings.clients.personEdit'))))
</script>

<template>
  <OfficeLayout :title="title" :back="back">
    <div class="mx-auto w-full max-w-[44rem] px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] desk:px-6 desk:pt-6 desk:pb-28">
      <AsyncRegion :region="region" shape="form" @retry="retry">
        <p v-if="!isNew && !person" class="py-10 text-center text-muted">{{ t('businessSettings.clients.personGone') }}</p>
        <PersonForm
          v-else
          id="person-form"
          class="ui-card rounded-lg p-4 desk:p-5"
          :person="person"
          :locations="places"
          :roles="personRoles.choices.value"
          :saving="saving"
          :error="error"
          @invite="invite"
          @change="(values, roles) => save({ kind: 'person', ...values }, roles)"
        />
      </AsyncRegion>
    </div>
    <template v-if="isNew || person" #bar>
      <AsyncButton type="submit" form="person-form" class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60" :busy="saving" :label="isNew ? t('businessSettings.clients.addPerson') : t('businessSettings.clients.save')" :busy-label="t('common.saving')" />
    </template>
  </OfficeLayout>
</template>
