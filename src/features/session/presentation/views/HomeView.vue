<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { type RouteLocationRaw, RouterLink, useRouter } from 'vue-router'

import { useAccount } from '@/shared/account'
import SignOut from '@/shared/SignOut.vue'
import { useMembershipsQuery } from '../../data/queries'
import { type AppPart, type ReadyRole, startingPart } from '@core/permissions'

import type { Membership } from '../../model'
import { useSessionStore } from '../../state/session'

/**
 * Where signing in leads. Someone with one place to work goes straight to it; this page is for
 * everyone else: several places to choose from, or none yet.
 */
const { t } = useI18n()
const session = useSessionStore()
const account = useAccount()
const router = useRouter()
const memberships = useMembershipsQuery(computed(() => session.user))

const ready: Record<ReadyRole, () => string> = {
  admin: () => t('businessSettings.roles.ready.admin'),
  billing: () => t('businessSettings.roles.ready.billing'),
  driver: () => t('businessSettings.roles.ready.driver'),
  customer: () => t('businessSettings.roles.ready.customer'),
  customer_view: () => t('businessSettings.roles.ready.customer_view'),
}
/** Their role's name: the business's own, else a ready-made one's in the reader's language. */
const roleName = ({ role }: Membership) => role.name ?? (role.ready ? ready[role.ready]() : '')

const screens: Record<AppPart, RouteLocationRaw> = {
  orders: { name: 'office-inbox' },
  settings: { name: 'office-settings' },
  drive: { name: 'drive-load' },
  ordering: { name: 'order-usual' },
}
/** Where each place's work starts, from what their role allows; none when it opens nothing. */
function screensOf(membership: Membership): RouteLocationRaw | undefined {
  const part = startingPart(membership.permissions)
  return part ? screens[part] : undefined
}
/** The places where they may open something. */
const places = computed(() => (memberships.data.value ?? []).filter((membership) => screensOf(membership)))

/** Their only place to work, when its screens exist. */
const only = computed(() => {
  const [first, ...others] = places.value
  return first && others.length === 0 ? screensOf(first) : undefined
})
watch(only, (screens) => screens && void router.replace(screens), { immediate: true })
</script>

<template>
  <main class="mx-auto max-w-md px-4 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
    <div class="ui-card rounded-lg p-6 max-sm:p-5">
      <p class="text-muted [overflow-wrap:anywhere]">{{ session.user?.email }}</p>
      <p v-if="memberships.isPending.value || only" class="mt-4 text-muted" role="status">{{ t('session.loading') }}</p>
      <div v-else-if="memberships.isError.value" class="mt-4" role="alert">
        <p class="font-semibold">{{ t('order.loadFailed') }}</p>
        <button type="button" class="raised pressable mt-3 h-11 rounded-lg border border-key-edge bg-key px-5 active:bg-tap" @click="memberships.refetch()">{{ t('order.retry') }}</button>
      </div>
      <p v-else-if="places.length === 0" class="mt-4">{{ t('session.noAccess') }}</p>
      <ul v-else class="mt-2">
        <li v-for="membership in places" :key="membership.id" class="border-b border-line py-3 last:border-b-0">
          <RouterLink :to="screensOf(membership) ?? '/'" class="pressable block min-h-11 rounded-lg active:bg-tap">
            <span class="block text-lg font-semibold [overflow-wrap:anywhere]">{{ membership.business.name }}</span>
            <span class="text-muted">{{ roleName(membership) }}</span>
          </RouterLink>
        </li>
      </ul>
      <SignOut v-if="account" class="-mx-3 mt-4" :account="account" />
    </div>
  </main>
</template>
