import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SignInError } from '../../model'
import { createSupabaseSession } from '../supabaseSession'

const auth = vi.hoisted(() => ({ signInWithOtp: vi.fn(), verifyOtp: vi.fn(), signOut: vi.fn(), getSession: vi.fn() }))
const from = vi.hoisted(() => vi.fn())
vi.mock('@/shared/api/client', () => ({ api: () => ({ auth, from }) }))
const chooseSignInWay = vi.hoisted(() => vi.fn())
vi.mock('@/shared/api/signInChoice', () => ({ chooseSignInWay }))

const problemOf = (work: Promise<unknown>) =>
  work.then(
    () => undefined,
    (error: unknown) => (error instanceof SignInError ? error.problem : error),
  )

describe('signing in through Supabase', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubGlobal('location', { host: 'portal.example.com' })
  })

  it('never makes an account', async () => {
    auth.signInWithOtp.mockResolvedValue({ error: null })
    await createSupabaseSession().requestCode('ana@example.com', 'email')
    expect(auth.signInWithOtp).toHaveBeenCalledWith({ email: 'ana@example.com', options: { shouldCreateUser: false } })
  })

  it('keeps how the code comes, for this page’s business, before asking for it', async () => {
    auth.signInWithOtp.mockResolvedValue({ error: null })
    await createSupabaseSession().requestCode('ana@example.com', 'text')
    expect(chooseSignInWay).toHaveBeenCalledWith('portal.example.com', 'ana@example.com', 'text')
    expect(chooseSignInWay.mock.invocationCallOrder[0]).toBeLessThan(auth.signInWithOtp.mock.invocationCallOrder[0] ?? 0)
  })

  it('stops a text whose choice was not kept, but still emails a code', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    chooseSignInWay.mockRejectedValue(new Error('500'))
    auth.signInWithOtp.mockResolvedValue({ error: null })
    expect(await problemOf(createSupabaseSession().requestCode('ana@example.com', 'text'))).toBe('notSent')
    expect(auth.signInWithOtp).not.toHaveBeenCalled()
    await expect(createSupabaseSession().requestCode('ana@example.com', 'email')).resolves.toBeUndefined()
    expect(auth.signInWithOtp).toHaveBeenCalledTimes(1)
  })

  it.each(['otp_disabled', 'signup_disabled', 'user_not_found'])('answers an unknown address as it does a known one (%s)', async (code) => {
    auth.signInWithOtp.mockResolvedValue({ error: { code, status: 422 } })
    await expect(createSupabaseSession().requestCode('nobody@example.com', 'email')).resolves.toBeUndefined()
  })

  it.each([
    [{ status: 429, code: 'over_email_send_rate_limit' }, 'tooMany'],
    [{ status: 500 }, 'notSent'],
    [{ status: 0 }, 'offline'],
    [{}, 'offline'],
  ])('says why a code was not sent: %j', async (error, problem) => {
    auth.signInWithOtp.mockResolvedValue({ error })
    expect(await problemOf(createSupabaseSession().requestCode('ana@example.com', 'email'))).toBe(problem)
  })

  it.each([
    [{ status: 403, code: 'otp_expired' }, 'wrongCode'],
    [{ status: 429 }, 'tooMany'],
    [{}, 'offline'],
  ])('says why a code was refused: %j', async (error, problem) => {
    auth.verifyOtp.mockResolvedValue({ data: { user: null }, error })
    expect(await problemOf(createSupabaseSession().verifyCode('ana@example.com', '123456'))).toBe(problem)
  })

  it('lets nobody in without a user', async () => {
    auth.verifyOtp.mockResolvedValue({ data: { user: null }, error: null })
    expect(await problemOf(createSupabaseSession().verifyCode('ana@example.com', '123456'))).toBe('wrongCode')
  })

  it('signs out of this device only, even without a connection', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    auth.signOut.mockResolvedValue({ error: { message: 'offline' } })
    await expect(createSupabaseSession().signOut()).resolves.toBeUndefined()
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('reads the person’s own places, and none when nobody is signed in', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } })
    expect(await createSupabaseSession().listMemberships()).toEqual([])
    expect(from).not.toHaveBeenCalled()

    auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'ana' } } } })
    const rows = [
      {
        id: 'm',
        name: 'Ana',
        roles: { ready: 'customer_view', name: null, permissions: ['order.open'] },
        membership_locations: [{ roles: { permissions: ['order.open', 'orders.place', 'made.up'] } }, { roles: null }],
        businesses: { id: 'b', name: 'Mercado' },
      },
    ]
    const is = vi.fn().mockResolvedValue({ data: rows, error: null })
    const eq = vi.fn(() => ({ is }))
    from.mockReturnValue({ select: () => ({ eq }) })
    // A role held at a location counts too; a permission the app does not know is left out.
    expect(await createSupabaseSession().listMemberships()).toEqual([
      { id: 'm', name: 'Ana', role: { ready: 'customer_view' }, permissions: ['order.open', 'orders.place'], business: { id: 'b', name: 'Mercado' } },
    ])
    expect(eq).toHaveBeenCalledWith('user_id', 'ana')
    expect(is).toHaveBeenCalledWith('removed_at', null)
  })
})

describe('signing in with a link', () => {
  beforeEach(() => vi.resetAllMocks())

  it('uses the link’s token once, as an email code', async () => {
    auth.verifyOtp.mockResolvedValue({ data: { user: { id: 'ana', email: 'ana@example.com' } }, error: null })
    expect(await createSupabaseSession().signInWithLink('f'.repeat(56))).toEqual({ id: 'ana', email: 'ana@example.com' })
    expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: 'f'.repeat(56), type: 'email' })
  })

  it.each([
    [{ code: 'otp_expired', status: 403 }, 'wrongCode'],
    [{ status: 429 }, 'tooMany'],
    [{ status: 0 }, 'offline'],
  ])('says why a link did not sign in (%o)', async (error, problem) => {
    auth.verifyOtp.mockResolvedValue({ data: { user: null }, error })
    expect(await problemOf(createSupabaseSession().signInWithLink('f'.repeat(56)))).toBe(problem)
  })
})
