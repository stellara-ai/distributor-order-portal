import { describe, expect, it } from 'vitest'

import { EnvError, parseAppEnv } from '../env'

const valid = {
  MODE: 'production',
  VITE_SUPABASE_URL: 'https://abcdefghijklmnop.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example',
}

function problemsOf(raw: Record<string, unknown>) {
  try {
    parseAppEnv(raw)
  } catch (error) {
    if (error instanceof EnvError) return error.problems
    throw error
  }
  return []
}

describe('parseAppEnv', () => {
  it('returns the typed values when everything is present', () => {
    expect(parseAppEnv(valid)).toEqual({
      environment: 'production',
      supabaseUrl: 'https://abcdefghijklmnop.supabase.co',
      supabasePublishableKey: 'sb_publishable_example',
    })
  })

  it('names the local, staging and production environments from the build mode', () => {
    const local = { ...valid, MODE: 'development', VITE_SUPABASE_URL: 'http://127.0.0.1:54321' }
    expect(parseAppEnv(local).environment).toBe('local')
    expect(parseAppEnv({ ...valid, MODE: 'staging' }).environment).toBe('staging')
    expect(parseAppEnv(valid).environment).toBe('production')
  })

  it('refuses a build mode that is not one of the three environments', () => {
    expect(problemsOf({ ...valid, MODE: 'preview' }).map((p) => p.variable)).toEqual(['MODE'])
  })

  it('fails when a variable is missing, and names it', () => {
    const rest = { MODE: valid.MODE, VITE_SUPABASE_PUBLISHABLE_KEY: valid.VITE_SUPABASE_PUBLISHABLE_KEY }
    expect(() => parseAppEnv(rest)).toThrow(EnvError)
    expect(() => parseAppEnv(rest)).toThrow(/VITE_SUPABASE_URL/)
  })

  it('treats an empty value as missing', () => {
    const problems = problemsOf({ ...valid, VITE_SUPABASE_PUBLISHABLE_KEY: '' })
    expect(problems.map((p) => p.variable)).toEqual(['VITE_SUPABASE_PUBLISHABLE_KEY'])
  })

  it('reports every problem at once', () => {
    const problems = problemsOf({ MODE: 'production' })
    expect(problems.map((p) => p.variable)).toEqual([
      'VITE_SUPABASE_URL',
      'VITE_SUPABASE_PUBLISHABLE_KEY',
    ])
  })

  it('refuses a secret key in the place of the publishable key, without repeating it', () => {
    const raw = { ...valid, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_do_not_print' }
    expect(problemsOf(raw).map((p) => p.variable)).toEqual(['VITE_SUPABASE_PUBLISHABLE_KEY'])
    expect(() => parseAppEnv(raw)).not.toThrow(/do_not_print/)
  })

  it('requires https outside the local environment', () => {
    const raw = { ...valid, VITE_SUPABASE_URL: 'http://abcdefghijklmnop.supabase.co' }
    expect(problemsOf(raw).map((p) => p.variable)).toEqual(['VITE_SUPABASE_URL'])
    expect(parseAppEnv({ ...raw, MODE: 'development' }).supabaseUrl).toBe(raw.VITE_SUPABASE_URL)
  })
})
