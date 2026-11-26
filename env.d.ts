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
