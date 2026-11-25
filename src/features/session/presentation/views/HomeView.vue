<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { type RouteLocationRaw, RouterLink, useRouter } from 'vue-router'

import { useMembershipsQuery } from '../../data/queries'
import { useSessionSource } from '../../data/source'
import type { Role } from '../../model'
import { useSessionStore } from '../../state/session'

/** Who is signed in and what they may open. */
const { t } = useI18n()
const router = useRouter()
const session = useSessionStore()
const source = useSessionSource()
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

async function signOut() {
  await source.signOut()
  session.set(undefined)
  await router.replace({ name: 'sign-in' })
}
</script>

<template>
  <main class="mx-auto max-w-md px-4 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
    <div class="ui-card rounded-lg p-6 max-sm:p-5">
      <p class="text-muted [overflow-wrap:anywhere]">{{ session.user?.email }}</p>
      <p v-if="memberships.isPending.value" class="mt-4 text-muted" role="status">{{ t('session.loading') }}</p>
      <div v-else-if="memberships.isError.value" class="mt-4" role="alert">
        <p class="font-semibold">{{ t('order.loadFailed') }}</p>
        <button type="button" class="pressable mt-3 h-11 rounded-lg border border-key-edge bg-key px-5 active:bg-tap" @click="memberships.refetch()">{{ t('order.retry') }}</button>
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
      <button type="button" class="pressable mt-4 min-h-13 w-full rounded-lg border border-key-edge bg-key px-4 active:bg-tap" @click="signOut">{{ t('session.signOut') }}</button>
    </div>
  </main>
</template>
