<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { type RouteLocationRaw, RouterLink, useRouter } from 'vue-router'

import { useAccount } from '@/shared/account'
import SignOut from '@/shared/SignOut.vue'
import { useMembershipsQuery } from '../../data/queries'
import type { Role } from '../../model'
import { useSessionStore } from '../../state/session'

/**
 * Where signing in leads. Someone with one place to work goes straight to it; this page is for
 * everyone else: several places to choose from, none yet, or a role whose screens come later.
 */
const { t } = useI18n()
const session = useSessionStore()
const account = useAccount()
const router = useRouter()
const memberships = useMembershipsQuery(computed(() => session.user))

function roleName(role: Role): string {
  if (role === 'admin') return t('session.roles.admin')
  return role === 'driver' ? t('session.roles.driver') : t('session.roles.client')
}

/** Where each role works. A driver's screens come later. */
function screensOf(role: Role): RouteLocationRaw | undefined {
  if (role === 'admin') return { name: 'office-inbox' }
  return role === 'client' ? { name: 'order-usual' } : undefined
}

/** Their only place to work, when its screens exist. */
const only = computed(() => {
  const [first, ...others] = memberships.data.value ?? []
  return first && others.length === 0 ? screensOf(first.role) : undefined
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
      <p v-else-if="memberships.data.value?.length === 0" class="mt-4">{{ t('session.noAccess') }}</p>
      <ul v-else class="mt-2">
        <li v-for="membership in memberships.data.value" :key="membership.id" class="border-b border-line py-3 last:border-b-0">
          <component
            :is="screensOf(membership.role) ? RouterLink : 'div'"
            :to="screensOf(membership.role)"
            class="block rounded-lg"
            :class="{ 'pressable min-h-11 active:bg-tap': screensOf(membership.role) }"
          >
            <span class="block text-lg font-semibold [overflow-wrap:anywhere]">{{ membership.business.name }}</span>
            <span class="text-muted">{{ roleName(membership.role) }}</span>
          </component>
        </li>
      </ul>
      <SignOut v-if="account" class="-mx-3 mt-4" :account="account" />
    </div>
  </main>
</template>
