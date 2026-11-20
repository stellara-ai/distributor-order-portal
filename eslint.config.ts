import { globalIgnores } from 'eslint/config'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import pluginVue from 'eslint-plugin-vue'
import pluginVitest from '@vitest/eslint-plugin'
import pluginVueI18n from '@intlify/eslint-plugin-vue-i18n'

export default defineConfigWithVueTs(
  {
    name: 'app/files-to-lint',
    files: ['**/*.{vue,ts,mts,tsx}'],
  },

  globalIgnores(['**/dist/**', '**/dist-ssr/**', '**/coverage/**', 'inputs/**']),

  ...pluginVue.configs['flat/essential'],
  vueTsConfigs.recommended,

  // No screen text typed into a component, and no key that is missing from a language.
  {
    name: 'app/translations',
    files: ['**/*.{vue,ts}'],
    plugins: { '@intlify/vue-i18n': pluginVueI18n },
    rules: {
      '@intlify/vue-i18n/no-raw-text': 'error',
      '@intlify/vue-i18n/no-missing-keys': 'error',
      '@intlify/vue-i18n/no-dynamic-keys': 'error',
    },
    settings: {
      'vue-i18n': {
        localeDir: './src/app/locales/*.json',
        messageSyntaxVersion: '^11.0.0',
      },
    },
  },

  {
    ...pluginVitest.configs.recommended,
    files: ['src/**/__tests__/*', 'supabase/functions/**/__tests__/*'],
  },
)
