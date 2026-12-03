import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

import { parseAppEnv } from './src/app/env.ts'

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
    // Every screen is the one page; Bunny's own error page is not one of them.
    navigateFallback: '/index.html',
    // Public pages outside the app (the Terms and Privacy pages) open as themselves.
    navigateFallbackDenylist: [/^\/bunnycdn_errors\//, /^\/legal\//],
    cleanupOutdatedCaches: true,
    // App alerts: showing one, the count on the icon, and opening its page (public/push-sw.js).
    importScripts: ['push-sw.js'],
  },
})

// https://vite.dev/config/
export default defineConfig({
  define: { __APP_RELEASE__: JSON.stringify(release) },
  plugins: [checkEnv(), vue(), tailwindcss(), installable, publishRelease()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // Pure rules shared with the Edge Functions, which import the same files by relative path.
      '@core': fileURLToPath(new URL('./supabase/functions/_shared/core', import.meta.url)),
    },
  },
})
