// @vitest-environment happy-dom
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import { i18n } from '@/shared/i18n'
import { type SessionSource, sessionSourceKey } from '../../../data/source'
import type { Membership, Role } from '../../../model'
import { useSessionStore } from '../../../state/session'
import HomeView from '../HomeView.vue'

enableAutoUnmount(afterEach)

const screen = { render: () => null }
const member = (role: Role, name = 'Business'): Membership => ({ id: `${role}-${name}`, name: 'Ana', role, business: { id: name, name } })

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
  it.each<[Role, string]>([
    ['admin', 'office-inbox'],
    ['client', 'order-usual'],
  ])('is straight to work for a %s with one place', async (role, wanted) => {
    expect((await signIn([member(role)])).at).toBe(wanted)
  })

  it('is a choice for someone with several places', async () => {
    const { at, text } = await signIn([member('admin', 'One'), member('admin', 'Two')])
    expect(at).toBe('home')
    expect(text).toContain('One')
    expect(text).toContain('Two')
  })

  it('is this page for a driver, whose screens come later, and for someone with no access', async () => {
    expect((await signIn([member('driver')])).at).toBe('home')
    const nobody = await signIn([])
    expect(nobody.at).toBe('home')
    expect(nobody.text).toContain('No business has given you access yet.')
  })
})
