// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useDraftStore } from '@/features/ordering'
import { type SessionSource, useSessionStore } from '@/features/session'
import { createAccount } from '../account'

const screen = { render: () => null }

async function signedIn(signOut: () => Promise<void>, forgetDevice?: () => Promise<void>) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/sign-in', name: 'sign-in', component: screen },
      { path: '/order', component: screen },
    ],
  })
  await router.push('/order')
  useSessionStore().set({ id: 'ana', email: 'ana@example.com' })
  return { router, account: createAccount(router, { signOut } as Partial<SessionSource> as SessionSource, forgetDevice) }
}

describe('signing out', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('takes the orders not sent, and does not bring the next person back to this screen', async () => {
    const { router, account } = await signedIn(async () => undefined)
    useDraftStore().setQuantity('kitchen', 'milk', 1000)
    expect([account.email.value, account.unsent.value]).toEqual(['ana@example.com', 1])
    await account.signOut()
    expect([account.email.value, account.unsent.value]).toEqual([undefined, 0])
    expect(router.currentRoute.value.fullPath).toBe('/sign-in')
  })

  it('erases nothing when it fails', async () => {
    const { account } = await signedIn(vi.fn().mockRejectedValue(new Error('storage')))
    useDraftStore().setQuantity('kitchen', 'milk', 1000)
    await expect(account.signOut()).rejects.toThrow('storage')
    expect([account.email.value, account.unsent.value]).toEqual(['ana@example.com', 1])
  })

  it('turns this device’s app alerts off first, while still signed in, and signs out even when that fails', async () => {
    const order: string[] = []
    const { account } = await signedIn(
      async () => void order.push('sign out'),
      async () => {
        order.push('forget device')
        throw new Error('offline')
      },
    )
    await account.signOut()
    expect(order).toEqual(['forget device', 'sign out'])
  })

  it('brings this device’s alerts back for whoever signs in next', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/sign-in', name: 'sign-in', component: screen }] })
    const resume = vi.fn(async () => undefined)
    createAccount(router, { signOut: async () => undefined } as Partial<SessionSource> as SessionSource, async () => undefined, resume)
    useSessionStore().set({ id: 'marco', email: 'marco@example.com' })
    await nextTick()
    expect(resume).toHaveBeenCalledTimes(1)
    useSessionStore().set({ id: 'marco', email: 'marco@example.com' })
    await nextTick()
    expect(resume).toHaveBeenCalledTimes(1)
  })
})
