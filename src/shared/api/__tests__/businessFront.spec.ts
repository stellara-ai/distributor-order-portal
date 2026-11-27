import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { readBusinessFront } from '../businessFront'

function answer(body: unknown, status = 200) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })))
}

describe('the business a sign-in page is for', () => {
  beforeEach(() => vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.com'))
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('reads its name, colours and images by the address', async () => {
    answer({ business: { name: 'Mercado', primary: '#1a4d8f', mark: { wordmark: 'w.png' } } })
    await expect(readBusinessFront('portal.example.com')).resolves.toEqual({ name: 'Mercado', primary: '#1a4d8f', mark: { wordmark: 'w.png' } })
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toContain('front=1&host=portal.example.com')
  })

  it('says when the address is no business’s, and fails rather than guess', async () => {
    answer({ business: null })
    await expect(readBusinessFront('localhost:5173')).resolves.toBeNull()
    answer({}, 500)
    await expect(readBusinessFront('portal.example.com')).rejects.toThrow()
  })
})
