import { globalIgnores } from 'eslint/config'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import pluginVue from 'eslint-plugin-vue'
import pluginVitest from '@vitest/eslint-plugin'
import pluginVueI18n from '@intlify/eslint-plugin-vue-i18n'
import { architecture } from './eslint.architecture.js'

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
        localeDir: './src/shared/locales/*.json',
        messageSyntaxVersion: '^11.0.0',
      },
    },
  },

  // The shared rules stay pure: no framework, no database client, nothing from the app.
  {
    name: 'app/core-is-pure',
    files: ['supabase/functions/_shared/core/**/*.ts'],
    ignores: ['**/__tests__/*'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/*', 'vue', 'vue-*', 'pinia', '@supabase/*', '@tanstack/*', 'npm:*', 'jsr:*'],
              message: 'core holds pure rules only: no I/O and no imports from other layers.',
            },
          ],
        },
      ],
    },
  },

  {
    ...pluginVitest.configs.recommended,
    files: ['src/**/__tests__/*', 'supabase/functions/**/__tests__/*'],
  },

  // The folder and import rules. Warnings while the app is migrated: see docs/frontend-migration.md.
  ...architecture({ framework: 'vue', tsconfig: './tsconfig.app.json', severity: 'warn' }),

  // One place for colors (owner, 2026-12-05): a screen uses the theme's roles (`bg-well`, `text-muted`),
  // never a Tailwind palette color or a color in brackets, so a business's brand and a new look reach it.
  // `src/app/__tests__/colors.spec.ts` checks scripts and styles too.
  {
    name: 'app/colors-from-the-theme',
    files: ['src/**/*.vue'],
    ignores: ['src/prototype/**', 'src/features/*/prototype/**'],
    rules: {
      'vue/no-restricted-class': [
        'error',
        '/^(?:[\\w-]+:)*(?:bg|text|border|ring|fill|stroke|outline|divide|from|via|to|decoration|caret|accent|placeholder)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\\d{2,3})(?:\\/\\d+)?$/',
        '/-\\[(?:#|rgba?\\(|hsla?\\(|oklch\\()/',
      ],
    },
  },

  // FA-EX-003: the prototype folders stay outside the layout, approved 2026-11-22. See docs/frontend-migration.md
  {
    files: ['src/prototype/**', 'src/features/*/prototype/**'],
    rules: { 'boundaries/no-unknown-files': 'off', 'boundaries/dependencies': 'off' },
  },
)
