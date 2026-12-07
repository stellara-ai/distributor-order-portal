// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import { readyRoles, type ReadyRole } from '@core/permissions'

import type { SessionSource } from '@/features/session'
import { isDemo } from '../demo'
import { missingFor, refused } from '../noAccess'
import { guard, sameOrderElsewhere } from '../session'

type User = Awaited<ReturnType<SessionSource['currentUser']>>
const ana = { id: 'ana', email: 'ana@example.com' }
const screen = { render: () => null }
/** Where a visit ended: the address, and whether it says the role lacks something, with what. */
const ended = ({ router }: { router: ReturnType<typeof createRouter> }) => ({ path: router.currentRoute.value.path, refused: router.currentRoute.value.name === 'no-access' ? [...refused.value] : undefined })

async function visit(path: string, current: Promise<User>, roles: ReadyRole[] = ['admin'], answeredFirst = false) {
  let changed: (user: User) => void = () => undefined
  const source = {
    currentUser: () => current,
    listMemberships: async () => roles.map((role) => ({ id: role, name: 'Ana', role: { ready: role }, permissions: [...readyRoles[role]], business: { id: 'b', name: 'B' } })),
    onChange: (listen) => {
      changed = listen
      return () => undefined
    },
  } as Partial<SessionSource> as SessionSource
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/sign-in', name: 'sign-in', component: screen, meta: { public: true } },
      { path: '/sms', component: screen, meta: { public: true } },
      { path: '/', name: 'home', component: screen },
      { path: '/orders', component: screen },
      {
        path: '/office',
        meta: { opens: ['orders', 'settings'] },
        children: [
          { path: '', component: screen, meta: { opens: ['orders'] } },
          { path: 'settings', component: screen, meta: { opens: ['settings'] } },
          { path: 'settings/roles/x', component: screen, meta: { opens: ['settings'], needs: 'team.manage' } },
        ],
      },
      { path: '/drive', meta: { opens: ['drive'] }, children: [{ path: '', component: screen }] },
      { path: '/:refused(.*)*', name: 'no-access', component: screen },
    ],
  })
  const forget = vi.fn()
  guard(router, source, forget)
  const opening = router.push(path)
  // The session's first answer can come while the first screen is still opening.
  if (answeredFirst) changed(await current)
  await opening
  return { router, forget, change: (user: User) => changed(user) }
}

describe('who may open a screen', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('is nobody signed out: they sign in first and come back', async () => {
    const { router } = await visit('/orders', Promise.resolve(undefined))
    expect(router.currentRoute.value.fullPath).toBe('/sign-in?redirect=/orders')
  })

  it('is whoever is signed in, who has no need of the sign-in screen', async () => {
    expect((await visit('/orders', Promise.resolve(ana))).router.currentRoute.value.path).toBe('/orders')
    expect((await visit('/sign-in', Promise.resolve(ana))).router.currentRoute.value.path).toBe('/')
  })

  it('is nobody when the session cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { router } = await visit('/orders', Promise.reject(new Error('storage')))
    expect(router.currentRoute.value.name).toBe('sign-in')
  })

  it('never shows one person what another read', async () => {
    const { forget, change } = await visit('/orders', Promise.resolve(ana))
    expect(forget).not.toHaveBeenCalled()
    change({ ...ana })
    expect(forget).not.toHaveBeenCalled()
    change({ id: 'luis', email: 'luis@example.com' })
    expect(forget).toHaveBeenCalledTimes(1)
    change(undefined)
    expect(forget).toHaveBeenCalledTimes(2)
  })

  it('opens a public page for nobody, even when the first answer comes before the page', async () => {
    const { router } = await visit('/sms', Promise.resolve(undefined), ['admin'], true)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(router.currentRoute.value.path).toBe('/sms')
  })

  it('ends at once when they sign out in another tab', async () => {
    const { router, change } = await visit('/orders', Promise.resolve(ana))
    change(undefined)
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('sign-in'))
  })
})

describe('the demo', () => {
  const storage = () => {
    const items = new Map<string, string>()
    return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) }
  }

  it('starts with a link, lasts as long as the tab, and is never in production', () => {
    const tab = storage()
    expect(isDemo('development', '', tab)).toBe(false)
    expect(isDemo('development', '?data=demo', tab)).toBe(true)
    expect(isDemo('staging', '', tab)).toBe(true)
    expect(isDemo('production', '?data=demo', tab)).toBe(false)
  })

  it('keeps a driver to the driver\'s screens, saying what their role lacks at the address asked for, and lets the office open both', async () => {
    expect(ended(await visit('/office', Promise.resolve(ana), ['driver']))).toEqual({ path: '/office', refused: ['office.open', 'settings.manage', 'team.manage', 'clients.manage', 'routes.manage', 'printing.manage', 'products.manage', 'prices.set'] })
    expect((await visit('/drive', Promise.resolve(ana), ['driver'])).router.currentRoute.value.path).toBe('/drive')
    expect((await visit('/office', Promise.resolve(ana), ['admin'])).router.currentRoute.value.path).toBe('/office')
    expect((await visit('/drive', Promise.resolve(ana), ['admin'])).router.currentRoute.value.path).toBe('/drive')
    expect(ended(await visit('/drive', Promise.resolve(ana), ['customer']))).toEqual({ path: '/drive', refused: ['drive.open', 'loading.mark', 'deliveries.record'] })
  })

  it('opens Negocio to whoever keeps a section of it (Billing sets prices), never to a driver', async () => {
    expect((await visit('/office', Promise.resolve(ana), ['billing'])).router.currentRoute.value.path).toBe('/office')
    expect((await visit('/office/settings', Promise.resolve(ana), ['billing'])).router.currentRoute.value.path).toBe('/office/settings')
    expect((await visit('/office/settings/prices/x', Promise.resolve(ana), ['billing'])).router.currentRoute.value.path).toBe('/office/settings/prices/x')
    expect((await visit('/office/settings', Promise.resolve(ana), ['admin'])).router.currentRoute.value.path).toBe('/office/settings')
    expect(ended(await visit('/office/settings', Promise.resolve(ana), ['driver'])).path).toBe('/office/settings')
  })

  it('opens a single role\'s page only to whoever keeps people and roles', async () => {
    expect((await visit('/office/settings/roles/x', Promise.resolve(ana), ['admin'])).router.currentRoute.value.path).toBe('/office/settings/roles/x')
    const keeper = { id: 'k', name: 'Ana', role: {}, permissions: ['clients.manage' as const], business: { id: 'b', name: 'B' } }
    const source = {
      currentUser: () => Promise.resolve(ana),
      listMemberships: async () => [keeper],
      onChange: () => () => undefined,
    } as Partial<SessionSource> as SessionSource
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: screen },
        { path: '/sign-in', name: 'sign-in', component: screen, meta: { public: true } },
        { path: '/office/settings/roles/x', component: screen, meta: { opens: ['settings'], needs: 'team.manage' } },
        { path: '/office/settings/clients/x', component: screen, meta: { opens: ['settings'], needs: 'clients.manage' } },
        { path: '/:refused(.*)*', name: 'no-access', component: screen },
      ],
    })
    guard(router, source, vi.fn())
    await router.push('/office/settings/roles/x')
    expect(ended({ router })).toEqual({ path: '/office/settings/roles/x', refused: ['team.manage'] })
    await router.push('/office/settings/clients/x')
    expect(router.currentRoute.value.path).toBe('/office/settings/clients/x')
  })
})

describe('what a role lacks to open a screen', () => {
  const all = () => true
  it('is nothing when every level opens and the screen\'s own need is held', () => {
    expect(missingFor([{ opens: ['orders'] }, { needs: 'payments.manage' }], ['office.open', 'payments.manage'], all)).toBeUndefined()
  })
  it('is the one permission a screen needs', () => {
    expect(missingFor([{ opens: ['orders', 'settings'] }, { opens: ['orders', 'settings'], needs: 'payments.manage' }], ['settings.manage'], all)).toEqual(['payments.manage'])
  })
  it('is every permission that would open the part, any one of them, before the screen\'s own need', () => {
    expect(missingFor([{ opens: ['drive'], needs: 'deliveries.record' }], [], () => false)).toEqual(['drive.open', 'loading.mark', 'deliveries.record'])
    expect(missingFor([{ opens: ['orders', 'ordering'] }], [], () => false)).toEqual(['office.open', 'order.open'])
  })
})

describe('an order’s link for the other side', () => {
  it('takes the office from a customer’s link to its own page for the order', () => {
    expect(sameOrderElsewhere({ name: 'order-history', params: {}, query: { order: '1050' } }, ['office.open'])).toEqual({ name: 'office-order', params: { reference: '1050' } })
  })

  it('takes a customer from the office’s link to their own history of the order', () => {
    expect(sameOrderElsewhere({ name: 'office-order', params: { reference: '1050' }, query: {} }, ['order.open'])).toEqual({ name: 'order-history', query: { order: '1050' } })
  })

  it('sends anyone else home', () => {
    expect(sameOrderElsewhere({ name: 'order-history', params: {}, query: { order: '1050' } }, ['drive.open'])).toBeUndefined()
    expect(sameOrderElsewhere({ name: 'order-history', params: {}, query: {} }, ['office.open'])).toBeUndefined()
    expect(sameOrderElsewhere({ name: 'office-settings', params: {}, query: {} }, ['order.open'])).toBeUndefined()
  })
})
