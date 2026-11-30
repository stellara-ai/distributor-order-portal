<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { RefusedError } from '@core/orderInput'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useRegion } from '@/shared/region'
import { isNotAllowed } from '@/shared/notAllowed'
import { useMembersQuery, useRoleChange, useRolesQuery, useTeamChange } from '../../data/queries'
import type { MemberChange, NewMember } from '../../model/settings'
import MemberForm from '../components/settings/MemberForm.vue'
import { useRoleWords } from './useRoleWords'

/**
 * The office and the drivers. Adding someone gives them a sign-in at once: they sign in with their
 * email and the code it receives. The office always keeps at least one person. Chefs are added on
 * their client's page.
 */
const { t } = useI18n()
const members = useMembersQuery()
const { region, retry } = useRegion(members)
const change = useTeamChange()
const roleChange = useRoleChange()
const roles = useRolesQuery()
const words = useRoleWords()
const office = ['office.open', 'orders.edit', 'prices.set', 'products.manage', 'settings.manage', 'team.manage', 'clients.manage', 'routes.manage', 'printing.manage']
/** The roles one of the office or a driver may hold: those not for a client's people. */
const teamRoles = computed(() => (roles.data.value ?? []).filter((role) => !role.permissions.includes('order.open')).map((role) => ({ id: role.id, name: words.roleName(role), office: role.permissions.some((permission) => office.includes(permission)) })))
const form = useTemplateRef('form')
const error = ref<string>()
const added = ref<{ name: string; email: string }>()
const copied = ref(false)

function failed(failure: unknown) {
  const refusal = failure instanceof RefusedError ? failure.refusal : undefined
  error.value = isNotAllowed(failure)
    ? t('common.notAllowed')
    : refusal === 'last_office_member'
      ? t('businessSettings.users.lastOffice')
      : refusal === 'invalid' && failure instanceof RefusedError && failure.message === 'already_member'
        ? t('businessSettings.users.already')
        : refusal === 'invalid'
          ? t('businessSettings.errors.invalid')
          : t('businessSettings.errors.notSaved')
}
function invite(member: NewMember, roleId: string) {
  change.mutate(
    { kind: 'invite', member },
    {
      onSuccess(id) {
        if (typeof id === 'string' && roleId) roleChange.mutate({ kind: 'member', memberId: id, roleId }, { onError: failed })
        error.value = undefined
        form.value?.close()
        added.value = { name: member.name, email: member.email.trim().toLowerCase() }
        copied.value = false
      },
      onError: failed,
    },
  )
}
function edit(memberChange: MemberChange, roleId: string) {
  change.mutate(
    { kind: 'member', change: memberChange },
    {
      onSuccess() {
        const before = members.data.value?.find((member) => member.id === memberChange.id)?.roleId
        if (!memberChange.remove && roleId && roleId !== before) roleChange.mutate({ kind: 'member', memberId: memberChange.id, roleId }, { onError: failed })
        error.value = undefined
        form.value?.close()
      },
      onError: failed,
    },
  )
}
async function copyLink() {
  await navigator.clipboard.writeText(`${location.origin}/sign-in`)
  copied.value = true
}
</script>

<template>
  <div class="px-4 py-3.5">
    <div v-if="added" class="ui-motion-enter mb-3 rounded-lg bg-ok-tint px-4 py-3 text-ok" role="status">
      <p class="font-semibold">{{ t('businessSettings.users.added', { name: added.name, email: added.email }) }}</p>
      <button type="button" class="pressable mt-1 -ml-1 flex min-h-11 items-center gap-1.5 rounded-lg px-1 font-semibold underline underline-offset-4" @click="copyLink">
        <AppIcon :name="copied ? 'check' : 'copy'" :size="18" />{{ copied ? t('businessSettings.users.copied') : t('businessSettings.users.copyLink') }}
      </button>
    </div>
    <AsyncRegion :region="region" :count="3" @retry="retry">
    <ul class="divide-y divide-line rounded-lg border border-line">
      <li v-for="member in members.data.value" :key="member.id">
        <button type="button" class="pressable flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-well active:bg-tap" @click="(error = undefined), form?.open(member)">
          <span class="min-w-0 flex-1">
            <span class="block font-semibold [overflow-wrap:anywhere]">{{ member.name }}<span v-if="member.you" class="font-normal text-muted">{{ t('order.summary.separator') }}{{ t('businessSettings.users.you') }}</span></span>
            <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ member.email }}</span>
          </span>
          <span class="shrink-0 rounded-md bg-well px-2 py-0.5 text-sm font-semibold">{{ teamRoles.find((role) => role.id === member.roleId)?.name ?? (member.role === 'admin' ? t('businessSettings.users.office') : t('businessSettings.users.driver')) }}</span>
          <AppIcon name="chevron-right" :size="18" class="shrink-0 text-muted" />
        </button>
      </li>
    </ul>
    </AsyncRegion>
    <button type="button" class="raised pressable mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-key-edge bg-key font-semibold active:bg-tap" @click="(error = undefined), form?.open()">
      <AppIcon name="plus" :size="20" />{{ t('businessSettings.users.add') }}
    </button>
    <p class="mt-2 text-sm text-muted">{{ t('businessSettings.users.chefsHint') }}</p>
    <MemberForm ref="form" :saving="change.isPending.value || roleChange.isPending.value" :error="error" :roles="teamRoles" @invite="invite" @change="edit" />
  </div>
</template>
