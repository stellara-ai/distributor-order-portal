// The house import rules as ESLint config. Copied into a project as `eslint.architecture.js`
// and spread into its `eslint.config.js` AFTER the blocks that set the parser:
//
//   import { architecture } from './eslint.architecture.js'
//   export default [ ...existingConfig, ...architecture({ framework: 'vue' }) ]
//
// Needs: eslint-plugin-boundaries (7 or later) and eslint-import-resolver-typescript.
// `severity` is 'error' in a new project and 'warn' while an existing app is migrated;
// `overrides` sets one rule group to its own level as each is cleared.
import boundaries from 'eslint-plugin-boundaries'

const libraries = {
  vue: {
    query: ['@tanstack/vue-query'],
    store: ['pinia'],
    framework: ['vue', 'vue-router', 'vue-i18n'],
  },
  react: {
    query: ['@tanstack/react-query'],
    store: ['zustand', 'zustand/*'],
    framework: ['react', 'react/*', 'react-dom', 'react-dom/*', 'react-router', 'react-router/*', 'react-router-dom'],
  },
}

const same = { feature: '{{ from.element.captured.feature }}' }
const featureLayers = ['model', 'data', 'state', 'view', 'component', 'feature']

/**
 * @param {object} options
 * @param {'vue' | 'react'} options.framework
 * @param {string} [options.src] The source folder, from the project root.
 * @param {string} [options.tsconfig] The tsconfig that holds the path aliases.
 * @param {'error' | 'warn'} [options.severity]
 * @param {{ imports?: 'error' | 'warn' | 'off', network?: 'error' | 'warn' | 'off', size?: 'warn' | 'off' }} [options.overrides]
 */
export function architecture({ framework, src = 'src', tsconfig = './tsconfig.json', severity = 'error', overrides = {} }) {
  const libs = libraries[framework]
  if (!libs) throw new Error(`architecture(): framework must be 'vue' or 'react', got ${framework}`)
  const level = { imports: severity, network: severity, size: 'warn', ...overrides }
  const files = [`${src}/**/*.{ts,tsx,js,jsx,vue}`]

  return [
    {
      files,
      ignores: ['**/*.d.ts'],
      plugins: { boundaries },
      settings: {
        'import/resolver': { typescript: { alwaysTryTypes: true, project: tsconfig } },
        'boundaries/legacy-templates': false,
        // A feature's index.ts is its public surface.
        'boundaries/files': [{ pattern: `${src}/features/*/index.{ts,js}`, category: 'public' }],
        // First match wins, so the layer folders come before the feature folder that holds them.
        'boundaries/elements': [
          { type: 'app', pattern: `${src}/app` },
          { type: 'model', pattern: `${src}/features/*/model`, capture: ['feature'] },
          { type: 'data', pattern: `${src}/features/*/data`, capture: ['feature'] },
          { type: 'state', pattern: `${src}/features/*/state`, capture: ['feature'] },
          { type: 'view', pattern: `${src}/features/*/presentation/views`, capture: ['feature'] },
          { type: 'component', pattern: `${src}/features/*/presentation/components`, capture: ['feature'] },
          { type: 'feature', pattern: `${src}/features/*`, capture: ['feature'] },
          { type: 'shared-api', pattern: `${src}/shared/api` },
          { type: 'shared', pattern: `${src}/shared` },
          // This project: pure rules shared by browser and server, imported as @core (FA-EX-001).
          { type: 'core', pattern: 'supabase/functions/_shared/core', partialMatch: false },
        ],
      },
      rules: {
        // Every source file belongs to app, a feature layer or shared.
        'boundaries/no-unknown-files': level.imports,
        'boundaries/dependencies': [
          level.imports,
          {
            default: 'disallow',
            checkAllOrigins: true,
            policies: [
              // Packages are allowed unless a policy below says otherwise.
              { allow: { to: { module: { origin: 'external' } } } },
              // This project: so are Node's own modules (`node:fs` in a test).
              { allow: { to: { module: { origin: 'core' } } } },
              // This project: every layer may import the pure rules in @core (FA-EX-001).
              { allow: { to: { element: { type: 'core' } } } },
              // app: features through their index only, and shared.
              {
                from: { element: { type: 'app' } },
                allow: {
                  to: [
                    { element: { type: ['app', 'shared', 'shared-api'] } },
                    { element: { type: 'feature' }, file: { categories: 'public' } },
                  ],
                },
              },
              // shared imports no feature.
              { from: { element: { type: ['shared', 'shared-api'] } }, allow: { to: { element: { type: ['shared', 'shared-api'] } } } },
              // A feature imports shared; only data/ may use the API client.
              { from: { element: { type: featureLayers } }, allow: { to: { element: { type: 'shared' } } } },
              { from: { element: { type: 'data' } }, allow: { to: { element: { type: 'shared-api' } } } },
              // Inside one feature, imports point down.
              { from: { element: { type: 'feature' } }, allow: { to: { element: { type: ['model', 'data', 'state', 'view', 'component'], captured: same } } } },
              { from: { element: { type: 'view' } }, allow: { to: { element: { type: ['view', 'component', 'data', 'state', 'model'], captured: same } } } },
              { from: { element: { type: 'component' } }, allow: { to: { element: { type: ['component', 'model'], captured: same } } } },
              { from: { element: { type: 'data' } }, allow: { to: { element: { type: ['data', 'model'], captured: same } } } },
              { from: { element: { type: 'state' } }, allow: { to: { element: { type: ['state', 'model'], captured: same } } } },
              { from: { element: { type: 'model' } }, allow: { to: { element: { type: 'model', captured: same } } } },
              // Components render: no query and no store.
              {
                from: { element: { type: 'component' } },
                disallow: { to: { module: { origin: 'external', source: [...libs.query, ...libs.store] } } },
                message: 'A component renders props and emits events. Read the query or the store in a view and pass the result down.',
              },
              // Server state is not kept in a store.
              {
                from: { element: { type: 'state' } },
                disallow: { to: { module: { origin: 'external', source: libs.query } } },
                message: 'A store holds client state only. Server data stays in the query layer in data/.',
              },
              // model/ is pure.
              {
                from: { element: { type: 'model' } },
                disallow: { to: { module: { origin: 'external', source: [...libs.framework, ...libs.query, ...libs.store] } } },
                message: 'model/ holds types and pure rules: no framework, query or store imports.',
              },
            ],
          },
        ],
      },
    },
    {
      // Only data/ and shared/api make network calls.
      files,
      ignores: [`${src}/features/*/data/**`, `${src}/shared/api/**`, '**/*.{spec,test}.*'],
      rules: {
        'no-restricted-globals': [
          level.network,
          { name: 'fetch', message: 'Call the API through a composable or hook in data/.' },
          { name: 'XMLHttpRequest', message: 'Call the API through a composable or hook in data/.' },
        ],
        'no-restricted-imports': [
          level.network,
          { paths: [{ name: 'axios', message: 'Call the API through a composable or hook in data/.' }] },
        ],
      },
    },
    {
      // Size signals: a prompt to ask whether a file is doing two jobs, never a hard failure.
      files: [`${src}/features/*/presentation/**/*.{ts,tsx,js,jsx,vue}`],
      ignores: ['**/*.{spec,test}.*'],
      rules: { 'max-lines': [level.size, { max: 200, skipBlankLines: true, skipComments: true }] },
    },
  ]
}
