/**
 * Each business's install details (its web app manifest): the app's name and short name, its
 * icon and colours, for the address the app is opened at. Anyone may read it, before signing in,
 * as phones do when installing: it holds only what the sign-in page already shows.
 */
import { createClient } from '@supabase/supabase-js'

import { appShortName } from '../_shared/core/installName.ts'
import { projectKey } from '../_shared/server.ts'

const HOST = /^[a-z0-9.-]{3,253}(:\d{2,5})?$/
const GROUND = '#f5f5f7'
const HEX = /^#[0-9a-f]{6}$/i

const headers = { 'Content-Type': 'application/manifest+json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=300' }

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers })
  const asked = new URL(request.url).searchParams.get('host')?.toLowerCase() ?? ''
  if (!HOST.test(asked)) return new Response(null, { status: 400, headers })
  const origin = `${asked.startsWith('localhost') ? 'http' : 'https'}://${asked}`
  try {
    const url = Deno.env.get('SUPABASE_URL')
    if (!url) throw new Error('SUPABASE_URL is not set')
    const asServer = createClient(url, projectKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } })
    const { data, error } = await asServer.from('business_domains').select('businesses (name, branding)').eq('host', asked.replace(/:\d+$/, '')).maybeSingle()
    if (error) throw new Error(`Reading the business failed: ${error.code}`)
    const business = (data?.businesses ?? undefined) as { name: string; branding: Record<string, unknown> } | undefined

    const name = business?.name ?? 'Orders'
    const branding = business?.branding ?? {}
    const bar = typeof branding.bar === 'string' && HEX.test(branding.bar) ? branding.bar : GROUND
    const icon = typeof branding.iconPath === 'string' ? asServer.storage.from('brand').getPublicUrl(branding.iconPath).data.publicUrl : undefined
    const icons = icon
      ? [{ src: icon, sizes: '512x512', type: 'image/png', purpose: 'any' }]
      : [
          { src: `${origin}/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: `${origin}/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
        ]
    const manifest = {
      id: '/',
      name,
      short_name: appShortName(name, typeof branding.appName === 'string' ? branding.appName : undefined),
      start_url: `${origin}/`,
      scope: `${origin}/`,
      display: 'standalone',
      background_color: GROUND,
      theme_color: bar,
      icons,
    }
    return new Response(JSON.stringify(manifest), { headers })
  } catch (error) {
    console.error(`manifest: ${error instanceof Error ? error.message : 'unknown'}`)
    return new Response(null, { status: 500, headers })
  }
})
