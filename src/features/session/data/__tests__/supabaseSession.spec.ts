import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SignInError } from '../../model'
import { createSupabaseSession } from '../supabaseSession'

const auth = vi.hoisted(() => ({ signInWithOtp: vi.fn(), verifyOtp: vi.fn(), signOut: vi.fn(), getSession: vi.fn() }))
const from = vi.hoisted(() => vi.fn())
vi.mock('@/shared/api/client', () => ({ api: () => ({ auth, from }) }))

const problemOf = (work: Promise<unknown>) =>
  work.then(
    () => undefined,
    (error: unknown) => (error instanceof SignInError ? error.problem : error),
  )

describe('signing in through Supabase', () => {
  beforeEach(() => vi.resetAllMocks())

  it('never makes an account', async () => {
    auth.signInWithOtp.mockResolvedValue({ error: null })
    await createSupabaseSession().requestCode('ana@example.com')
    expect(auth.signInWithOtp).toHaveBeenCalledWith({ email: 'ana@example.com', options: { shouldCreateUser: false } })
  })

  it.each(['otp_disabled', 'signup_disabled', 'user_not_found'])('answers an unknown address as it does a known one (%s)', async (code) => {
    auth.signInWithOtp.mockResolvedValue({ error: { code, status: 422 } })
    await expect(createSupabaseSession().requestCode('nobody@example.com')).resolves.toBeUndefined()
  })

  it.each([
    [{ status: 429, code: 'over_email_send_rate_limit' }, 'tooMany'],
    [{ status: 500 }, 'notSent'],
    [{ status: 0 }, 'offline'],
    [{}, 'offline'],
  ])('says why a code was not sent: %j', async (error, problem) => {
    auth.signInWithOtp.mockResolvedValue({ error })
    expect(await problemOf(createSupabaseSession().requestCode('ana@example.com'))).toBe(problem)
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
