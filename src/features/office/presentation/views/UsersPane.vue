<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useRegion } from '@/shared/region'
import { useMembersQuery } from '../../data/queries'
import { useTeamRoles } from './useTeamRoles'
import { vListKeys } from '@/shared/listKeys'

/**
 * The office and the drivers. Adding someone gives them a sign-in at once: they sign in with their
 * email and the code it receives. The office always keeps at least one person. Chefs are added on
 * their client's page.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const members = useMembersQuery()
const { region, retry } = useRegion(members)
const teamRoles = useTeamRoles()
const copied = ref(false)
/** A person opens on their own page; back here, the one last opened is chosen, and one just added is announced. */
const chosen = computed(() => (typeof route.query.chosen === 'string' ? route.query.chosen : undefined))
const added = computed(() => {
  const member = typeof route.query.added === 'string' ? members.data.value?.find((item) => item.id === route.query.added) : undefined
  return member ? { name: member.name, email: member.email } : undefined
})
const open = (id: string) => void router.push({ name: 'office-member', params: { memberId: id } })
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
    <ul v-list-keys class="divide-y divide-line rounded-lg border border-line">
      <li v-for="member in members.data.value" :key="member.id">
        <button type="button" class="pressable flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left active:bg-tap" :class="member.id === chosen ? 'ui-chosen' : 'hover:bg-well'" @click="open(member.id)">
          <span class="min-w-0 flex-1">
            <span class="block font-semibold [overflow-wrap:anywhere]">{{ member.name }}<span v-if="member.you" class="font-normal text-muted">{{ t('order.summary.separator') }}{{ t('businessSettings.users.you') }}</span></span>
            <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ member.email }}</span>
          </span>
          <span class="shrink-0 rounded-md bg-well px-2 py-0.5 text-sm font-semibold">{{ teamRoles.find((role) => role.id === member.roleId)?.name }}</span>
          <AppIcon name="chevron-right" :size="18" class="shrink-0 text-muted" />
        </button>
      </li>
    </ul>
    </AsyncRegion>
    <button type="button" class="raised pressable mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-key-edge bg-key font-semibold active:bg-tap" @click="open('new')">
      <AppIcon name="plus" :size="20" />{{ t('businessSettings.users.add') }}
    </button>
    <p class="mt-2 text-sm text-muted">{{ t('businessSettings.users.chefsHint') }}</p>
  </div>
</template>
