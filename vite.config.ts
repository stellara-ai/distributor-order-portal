import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

import { parseAppEnv } from './src/app/env.ts'
import { appearances, type Appearance, type Look, looksCss, readTokens } from './src/shared/looks/tokens.ts'

// Refuses to start the dev server or build when a setting is missing or wrong,
// so a broken copy of the app is never served or deployed. Tests do not need the settings.
function checkEnv(): Plugin {
  return {
    name: 'app:check-env',
    config(_config, { mode }) {
      if (process.env.VITEST) return
      parseAppEnv({ ...loadEnv(mode, process.cwd()), MODE: mode })
    },
  }
}

// The oldest app still working with the server: raised in app-release.json only for a release that
// breaks older copies (a database change they cannot use). Each build carries its own number and
// publishes it as /release.json; an open app older than the published one must reload before it saves
// anything (src/shared/appRelease.ts). Not kept on the phone, so it is always asked of the site.
const release: number = JSON.parse(readFileSync(new URL('./app-release.json', import.meta.url), 'utf8')).release
function publishRelease(): Plugin {
  return {
    name: 'app:publish-release',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'release.json', source: JSON.stringify({ release }) })
    },
  }
}

// The Terms and Privacy pages (legal/) name the business that runs this portal and its contact
// address. Each build fills them from its own settings, so every business's site shows its own
// name and no other. Tests do not need the settings.
const legalPages = ['privacy.html', 'terms.html']
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}
function fillLegalPage(page: string, business: string, email: string): string {
  const template = readFileSync(new URL(`./legal/${page}`, import.meta.url), 'utf8')
  return template.replaceAll('%BUSINESS%', escapeHtml(business)).replaceAll('%EMAIL%', escapeHtml(email))
}
function legalSettings(mode: string): { business: string; email: string } {
  const env = loadEnv(mode, process.cwd(), '')
  const business = env.LEGAL_BUSINESS_NAME?.trim()
  const email = env.LEGAL_CONTACT_EMAIL?.trim()
  if (!business) throw new Error('LEGAL_BUSINESS_NAME is missing: the business named on the Terms and Privacy pages')
  if (!email || !/^[^\s@]+@[^\s@]+$/.test(email)) {
    throw new Error('LEGAL_CONTACT_EMAIL is missing or not an email: the contact address on the Terms and Privacy pages')
  }
  return { business, email }
}
/**
 * The looks (themes designed in Figma, `src/shared/looks/<look>/<appearance>.tokens.json`) as one style sheet,
 * `virtual:looks.css`, rebuilt when a token file changes. A token the app cannot use fails the build.
 */
function looksStylesheet(): Plugin {
  const id = 'virtual:looks.css'
  const folder = new URL('./src/shared/looks/', import.meta.url)
  const build = () => {
    const looks: Record<string, Look> = {}
    for (const look of readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name)) {
      for (const file of readdirSync(new URL(`${look}/`, folder))) {
        const appearance = file.replace(/\.tokens\.json$/, '') as Appearance
        if (!file.endsWith('.tokens.json') || !appearances.includes(appearance)) continue
        const where = `src/shared/looks/${look}/${file}`
        looks[look] = { ...looks[look], [appearance]: readTokens(JSON.parse(readFileSync(new URL(`${look}/${file}`, folder), 'utf8')), where, look) }
      }
    }
    return looksCss(looks)
  }
  return {
    name: 'looks-stylesheet',
    resolveId: (source) => (source === id ? `\0${id}` : undefined),
    load(resolvedId) {
      if (resolvedId !== `\0${id}`) return undefined
      for (const look of readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory())) this.addWatchFile(fileURLToPath(new URL(`${look.name}/`, folder)))
      return build()
    },
    handleHotUpdate({ file, server }) {
      if (!file.endsWith('.tokens.json')) return
      const module = server.moduleGraph.getModuleById(`\0${id}`)
      if (module) server.reloadModule(module)
    },
  }
}

function publishLegalPages(): Plugin {
  let settings: { business: string; email: string } | undefined
  return {
    name: 'app:legal-pages',
    config(_config, { mode }) {
      if (process.env.VITEST) return
      settings = legalSettings(mode)
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const page = req.url?.match(/^\/legal\/([a-z]+\.html)/)?.[1]
        if (!settings || !page || !legalPages.includes(page)) return next()
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.end(fillLegalPage(page, settings.business, settings.email))
      })
    },
    generateBundle() {
      if (!settings) return
      for (const page of legalPages) {
        this.emitFile({
          type: 'asset',
          fileName: `legal/${page}`,
          source: fillLegalPage(page, settings.business, settings.email),
        })
      }
    },
  }
}

// The app works as an installed app: a background helper keeps this build's files on the phone,
// so the app opens at once and without signal, and says when a new version is ready. The install
// details (name, icon, colors) are each business's own, served by the manifest server function,
// so the plugin makes none. Only this app's own files are kept; nothing from Supabase is.
const installable = VitePWA({
  registerType: 'prompt',
  injectRegister: false,
  manifest: false,
  workbox: {
    globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
    // A business's font comes when its brand asks for it, then stays for offline use; nobody downloads the others.
    globIgnores: ['fonts/**'],
    runtimeCaching: [
      {
        urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/fonts/'),
        handler: 'CacheFirst',
        options: { cacheName: 'brand-fonts', expiration: { maxEntries: 12 }, cacheableResponse: { statuses: [0, 200] } },
      },
    ],
    // Every screen is the one page; Bunny's own error page is not one of them.
    navigateFallback: '/index.html',
    // Public pages outside the app (the Terms and Privacy pages) open as themselves. The page a
    // sign-in link opens always comes from the site, never this saved copy: a copy saved before that
    // page existed would answer "Page not found".
    navigateFallbackDenylist: [/^\/bunnycdn_errors\//, /^\/legal\//, /^\/in$/],
    cleanupOutdatedCaches: true,
    // App alerts: showing one, the count on the icon, and opening its page (public/push-sw.js).
    importScripts: ['push-sw.js'],
  },
})

// https://vite.dev/config/
export default defineConfig({
  define: { __APP_RELEASE__: JSON.stringify(release) },
  plugins: [checkEnv(), looksStylesheet(), vue(), tailwindcss(), installable, publishRelease(), publishLegalPages()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // Pure rules shared with the Edge Functions, which import the same files by relative path.
      '@core': fileURLToPath(new URL('./supabase/functions/_shared/core', import.meta.url)),
    },
  },
})
