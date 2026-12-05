/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/vue" />

// Every VITE_ value is public and fixed at build time. Never a secret.
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

/** This build's release number, from app-release.json (vite.config.ts). */
declare const __APP_RELEASE__: number

// The looks (themes designed in Figma) as CSS variables, built from `src/shared/looks/*/*.tokens.json`.
declare module 'virtual:looks.css'
