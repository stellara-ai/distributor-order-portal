import * as z from 'zod'

// The browser's settings, checked once at startup and again by the build.
// Every value here is public and fixed at build time. Never a secret.

const environmentByMode = {
  development: 'local',
  staging: 'staging',
  production: 'production',
} as const

export type AppEnvironment = (typeof environmentByMode)[keyof typeof environmentByMode]

export interface AppEnv {
  environment: AppEnvironment
  supabaseUrl: string
  supabasePublishableKey: string
  /** Where browser errors go (Sentry); none, and they are not sent. Public by design. */
  sentryDsn: string | undefined
}

// Problems are worded here, never taken from the validator, so a value can never be printed.
const requirement = {
  MODE: 'must be development, staging or production',
  VITE_SUPABASE_URL: 'must be a web address, and start with https:// outside local work',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'must be a Supabase publishable key, which starts with sb_publishable_',
  VITE_SENTRY_DSN: 'must be a Sentry DSN, which starts with https:// (or be left out)',
} as const

type Variable = keyof typeof requirement

const schema = z
  .object({
    MODE: z.enum(['development', 'staging', 'production']),
    VITE_SUPABASE_URL: z.url({ protocol: /^https?$/ }),
    VITE_SUPABASE_PUBLISHABLE_KEY: z.string().startsWith('sb_publishable_'),
    VITE_SENTRY_DSN: z.union([z.literal(''), z.url({ protocol: /^https$/ })]).optional(),
  })
  .refine((raw) => raw.MODE === 'development' || raw.VITE_SUPABASE_URL.startsWith('https://'), {
    path: ['VITE_SUPABASE_URL'],
  })

export interface EnvProblem {
  variable: Variable
  problem: string
}

export class EnvError extends Error {
  readonly problems: readonly EnvProblem[]

  constructor(problems: readonly EnvProblem[]) {
    const lines = problems.map(({ variable, problem }) => `  ${variable} ${problem}`)
    super(
      ['The app cannot start. Fix these settings (see .env.example):', ...lines].join('\n'),
    )
    this.name = 'EnvError'
    this.problems = problems
  }
}

export function parseAppEnv(raw: Record<string, unknown>): AppEnv {
  const result = schema.safeParse(raw)
  if (!result.success) {
    const variables = new Set(result.error.issues.map((issue) => issue.path[0] as Variable))
    throw new EnvError(
      [...variables].map((variable) => {
        const value = raw[variable]
        const missing = value === undefined || value === ''
        return { variable, problem: missing ? 'is missing' : requirement[variable] }
      }),
    )
  }
  return {
    environment: environmentByMode[result.data.MODE],
    supabaseUrl: result.data.VITE_SUPABASE_URL,
    supabasePublishableKey: result.data.VITE_SUPABASE_PUBLISHABLE_KEY,
    sentryDsn: result.data.VITE_SENTRY_DSN || undefined,
  }
}
