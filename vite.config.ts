import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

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

// https://vite.dev/config/
export default defineConfig({
  plugins: [checkEnv(), vue(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // Pure rules shared with the Edge Functions, which import the same files by relative path.
      '@core': fileURLToPath(new URL('./supabase/functions/_shared/core', import.meta.url)),
    },
  },
})
