/**
 * Each business's install details (its web app manifest): the app's name and short name, its
 * icon and colors, for the address the app is opened at. Anyone may read it, before signing in,
 * as phones do when installing: it holds only what the sign-in page already shows.
 *
 * With `front=1`, the sign-in page's own details instead: the business's name, colors and images
 * (`{ business: null }` at an address that is no business's, where Stellara's look stays).
 */
import { createClient } from '@supabase/supabase-js'

import { barFills, barStyles, bottomBars } from '../_shared/core/barColors.ts'
import { fonts, shapes } from '../_shared/core/brandStyle.ts'
import { actionShapes, actionTints, cardSetting, depths, fieldStyles, glassSetting } from '../_shared/core/surfaces.ts'
import { neutralTones } from '../_shared/core/neutrals.ts'
import { textChoices } from '../_shared/core/contrast.ts'
import { appShortName } from '../_shared/core/installName.ts'
import { projectKey } from '../_shared/server.ts'

const HOST = /^[a-z0-9.-]{3,253}(:\d{2,5})?$/
const GROUND = '#f5f5f7'
const HEX = /^#[0-9a-f]{6}$/i

const headers = { 'Content-Type': 'application/manifest+json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=300' }
const jsonHeaders = { ...headers, 'Content-Type': 'application/json' }
const COLORS = ['primary', 'bar', 'barColor', 'barDark', 'background', 'greyColor'] as const

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers })
  const params = new URL(request.url).searchParams
  const asked = params.get('host')?.toLowerCase() ?? ''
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
    const address = (path: unknown) => (typeof path === 'string' ? asServer.storage.from('brand').getPublicUrl(path).data.publicUrl : undefined)

    if (params.get('front') === '1') {
      if (!business) return new Response(JSON.stringify({ business: null }), { headers: jsonHeaders })
      const colors = Object.fromEntries(COLORS.flatMap((key) => (typeof branding[key] === 'string' && HEX.test(branding[key]) ? [[key, branding[key]]] : [])))
      const styles = {
        ...((barStyles as readonly unknown[]).includes(branding.barStyle) ? { barStyle: branding.barStyle } : {}),
        ...((bottomBars as readonly unknown[]).includes(branding.bottomBar) ? { bottomBar: branding.bottomBar } : {}),
        ...((neutralTones as readonly unknown[]).includes(branding.neutral) ? { neutral: branding.neutral } : {}),
        ...((textChoices as readonly unknown[]).includes(branding.primaryText) ? { primaryText: branding.primaryText } : {}),
        ...((textChoices as readonly unknown[]).includes(branding.secondaryText) ? { secondaryText: branding.secondaryText } : {}),
        ...((shapes as readonly unknown[]).includes(branding.shape) ? { shape: branding.shape } : {}),
        ...((fonts as readonly unknown[]).includes(branding.font) ? { font: branding.font } : {}),
        ...(glassSetting.safeParse(branding.glass).success ? { glass: branding.glass } : {}),
        ...(cardSetting.safeParse(branding.card).success ? { card: branding.card } : {}),
        ...((fieldStyles as readonly unknown[]).includes(branding.fieldStyle) ? { fieldStyle: branding.fieldStyle } : {}),
        ...((depths as readonly unknown[]).includes(branding.buttonDepth) ? { buttonDepth: branding.buttonDepth } : {}),
        ...((depths as readonly unknown[]).includes(branding.topBarDepth) ? { topBarDepth: branding.topBarDepth } : {}),
        ...(branding.topBarFlatAtRest === true ? { topBarFlatAtRest: true } : {}),
        ...((actionTints as readonly unknown[]).includes(branding.actionsTint) && branding.actionsTint !== 'auto' ? { actionsTint: branding.actionsTint } : {}),
        ...((actionShapes as readonly unknown[]).includes(branding.actionsShape) && branding.actionsShape !== 'sheet' ? { actionsShape: branding.actionsShape } : {}),
      }
      const mark = Object.fromEntries(
        Object.entries({ icon: address(branding.iconPath), wordmark: address(branding.wordmarkPath), wordmarkDark: address(branding.wordmarkDarkPath) }).filter(([, url]) => url !== undefined),
      )
      return new Response(JSON.stringify({ business: { name: business.name, ...colors, ...styles, mark } }), { headers: jsonHeaders })
    }

    // The installed app's title bar takes the top bar's color, as the screens do.
    const bar = barFills(branding as Parameters<typeof barFills>[0]).top ?? GROUND
    const icon = address(branding.iconPath)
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
      // A link clicked while the app is open lands in that window (the app routes it), not a new one.
      launch_handler: { client_mode: ['navigate-existing', 'auto'] },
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
