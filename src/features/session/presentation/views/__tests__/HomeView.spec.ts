// @vitest-environment happy-dom
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import { i18n } from '@/shared/i18n'
import { type SessionSource, sessionSourceKey } from '../../../data/source'
import { readyRoles, type ReadyRole } from '@core/permissions'

import type { Membership } from '../../../model'
import { useSessionStore } from '../../../state/session'
import HomeView from '../HomeView.vue'

enableAutoUnmount(afterEach)

const screen = { render: () => null }
const member = (role: ReadyRole, name = 'Business'): Membership => ({ id: `${role}-${name}`, name: 'Ana', role: { ready: role }, permissions: [...readyRoles[role]], business: { id: name, name } })

async function signIn(memberships: Membership[]) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().set({ id: 'ana', email: 'ana@example.com' })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: HomeView },
      { path: '/order', name: 'order-usual', component: screen },
      { path: '/office', name: 'office-inbox', component: screen },
      { path: '/office/settings', name: 'office-settings', component: screen },
      { path: '/drive', name: 'drive-load', component: screen },
    ],
  })
  await router.push('/')
  const source = { listMemberships: async () => memberships } as Partial<SessionSource> as SessionSource
  const wrapper = mount(HomeView, { global: { plugins: [pinia, i18n, router, [VueQueryPlugin, { queryClient: new QueryClient() }]], provide: { [sessionSourceKey as symbol]: source } } })
  await flushPromises()
  await flushPromises()
  return { at: router.currentRoute.value.name, text: wrapper.text() }
}

describe('where signing in leads', () => {
  it.each<[ReadyRole, string]>([
    ['admin', 'office-inbox'],
    ['billing', 'office-inbox'],
    ['customer', 'order-usual'],
    ['customer_view', 'order-usual'],
    ['driver', 'drive-load'],
  ])('is straight to work for a %s with one place', async (role, wanted) => {
    expect((await signIn([member(role)])).at).toBe(wanted)
  })

  it('is the settings they keep, for a role that keeps only those', async () => {
    const keeper: Membership = { ...member('billing'), permissions: ['products.manage'] }
    expect((await signIn([keeper])).at).toBe('office-settings')
  })

  it('is this page for a role that opens nothing', async () => {
    const none: Membership = { ...member('billing'), permissions: [] }
    expect((await signIn([none])).text).toContain('No business has given you access yet.')
  })

  it('is a choice for someone with several places', async () => {
    const { at, text } = await signIn([member('admin', 'One'), member('admin', 'Two')])
    expect(at).toBe('home')
    expect(text).toContain('One')
    expect(text).toContain('Two')
  })

  it('is this page for someone with no access', async () => {
    const nobody = await signIn([])
    expect(nobody.at).toBe('home')
    expect(nobody.text).toContain('No business has given you access yet.')
  })
})
