<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { RefusedError } from '@core/orderInput'
import AsyncButton from '@/shared/AsyncButton.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { isNotAllowed } from '@/shared/notAllowed'
import { useRegion } from '@/shared/region'
import { useMembersQuery, useTeamChange } from '../../data/queries'
import type { MemberChange, NewMember } from '../../model/settings'
import MemberForm from '../components/settings/MemberForm.vue'
import OfficeLayout from './OfficeLayout.vue'
import { useTeamRoles } from './useTeamRoles'

/**
 * One of the business's own people (the office, a driver) on a page of its own: name, phone, role,
 * how they are told, and the language of their emails when added (Save in the bar). A new one at
 * "new" gets a sign-in at once. Removing is at the foot. Back to Users with the person chosen.
 */
const props = defineProps<{ memberId: string }>()
const { t } = useI18n()
const router = useRouter()
const members = useMembersQuery()
const { region, retry } = useRegion(members)
const change = useTeamChange()
const roles = useTeamRoles()
const error = ref<string>()

const isNew = computed(() => props.memberId === 'new')
const member = computed(() => (isNew.value ? undefined : members.data.value?.find((item) => item.id === props.memberId)))
const users = (query: Record<string, string> = {}) => ({ name: 'office-settings-section', params: { section: 'users' }, query })
const back = computed(() => users(member.value ? { chosen: member.value.id } : {}))

function failed(failure: unknown) {
  const refusal = failure instanceof RefusedError ? failure.refusal : undefined
  error.value = isNotAllowed(failure)
    ? t('common.notAllowed')
    : refusal === 'last_office_member' || refusal === 'last_manager'
      ? t('businessSettings.roles.lastManager')
      : refusal === 'drives_route'
        ? t('businessSettings.roles.drivesRoute')
      : refusal === 'invalid' && failure instanceof RefusedError && failure.message === 'already_member'
        ? t('businessSettings.users.already')
        : refusal === 'invalid'
          ? t('businessSettings.errors.invalid')
          : t('businessSettings.errors.notSaved')
}
function invite(values: NewMember) {
  error.value = undefined
  change.mutate({ kind: 'invite', member: values }, { onSuccess: (id) => void router.replace(users(id ? { added: id } : {})), onError: failed })
}
function edit(values: MemberChange) {
  error.value = undefined
  change.mutate({ kind: 'member', change: values }, { onSuccess: () => void router.replace(users(values.remove ? {} : { chosen: values.id })), onError: failed })
}
const title = computed(() => (isNew.value ? t('businessSettings.users.add') : (member.value?.name ?? t('businessSettings.users.edit'))))
</script>

<template>
  <OfficeLayout :title="title" :back="back">
    <div class="mx-auto w-full max-w-[44rem] px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] desk:px-6 desk:pt-6 desk:pb-28">
      <AsyncRegion :region="region" shape="form" @retry="retry">
        <p v-if="!isNew && !member" class="py-10 text-center text-muted">{{ t('businessSettings.clients.personGone') }}</p>
        <MemberForm v-else id="member-form" class="ui-card rounded-lg p-4 desk:p-5" :member="member" :roles="roles" :saving="change.isPending.value" :error="error" @invite="invite" @change="edit" />
      </AsyncRegion>
    </div>
    <template v-if="isNew || member" #bar>
      <AsyncButton type="submit" form="member-form" class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60" :busy="change.isPending.value" :label="isNew ? t('businessSettings.users.addButton') : t('businessSettings.users.save')" :busy-label="t('common.saving')" />
    </template>
  </OfficeLayout>
</template>
