# The import rules as lint config

`assets/eslint.architecture.js.tmpl` turns rules 1, 2 and 4 into ESLint errors. Copy it into the project root as `eslint.architecture.js`, contents unchanged (and `eslint.architecture.d.ts.tmpl` as `eslint.architecture.d.ts` when the project type-checks its ESLint config), and spread it into the project's flat config after the blocks that set the parser:

```js
import { architecture } from './eslint.architecture.js'

export default [
  // ...the project's existing config (Vue or TypeScript parser, recommended rules)
  ...architecture({ framework: 'vue' }), // or 'react'
]
```

Packages it needs (dev dependencies): `eslint-plugin-boundaries` 7 or later, and `eslint-import-resolver-typescript`. Adding a dependency to an existing project needs the person's yes.

Tested on ESLint 10 with `.vue`, `.ts` and `.tsx` files, path aliases and type-only imports (2026-11-22). Before changing the file, fetch the plugin's current documentation: its option names changed in versions 6 and 7.

## What it catches

| Rule in SKILL.md | Lint rule | Catches |
|---|---|---|
| 1 | `boundaries/dependencies` | A feature importing another feature or `app`; `shared` importing a feature; `app` reaching past a feature's `index.ts`; an import that points up inside a feature |
| 1 | `boundaries/no-unknown-files` | A source file that is not in `app`, a feature layer or `shared` |
| 2 | `boundaries/dependencies` | The API client imported outside `data/` |
| 2 | `no-restricted-globals`, `no-restricted-imports` | `fetch`, `XMLHttpRequest` or axios outside `data/` and `shared/api` |
| 3 | `boundaries/dependencies` | A store importing the query library |
| 4 | `boundaries/dependencies` | A component importing the query or store library; `model/` importing the framework |
| 4 | `max-lines` (warning) | A presentation file over 200 lines |

## What it cannot catch (review mode covers these)

- Server data copied into a store by hand.
- A business rule written in a view or component.
- A component reading the route.
- A network call through a client lint does not know (add its package name to `no-restricted-imports` in the project).
- Props count and template or JSX length in React. In Vue, add `vue/max-props` (7) and `vue/max-lines-per-block` (template 100) as warnings if the project's `eslint-plugin-vue` has them.

## Options

| Option | Default | Use |
|---|---|---|
| `framework` | required | `'vue'` or `'react'`: which query, store and framework packages the rules name |
| `src` | `'src'` | The source folder |
| `tsconfig` | `'./tsconfig.json'` | The tsconfig holding the path aliases. A Vite project usually needs `'./tsconfig.app.json'` |
| `severity` | `'error'` | `'warn'` while an existing app is migrated |
| `overrides` | `{}` | `{ imports, network, size }`: one group at its own level, to promote each to an error as it is cleared |

If a path alias import is not being checked, the resolver is not reading the right tsconfig: an unresolved alias looks like a package and is silently allowed. Prove the config in every project by adding one bad import and seeing lint fail, then removing it.

## A project that differs

- **Another layout the person wants to keep** (for example `pages/` fixed by Nuxt or Next.js): change the `boundaries/elements` patterns in the project's copy to map its folders to the same element types. Keep the policies.
- **Another store or query library:** edit the `libraries` table in the project's copy.
- **An older ESLint config format, or another linter:** ask. Do not convert the project's lint setup as a side effect. `dependency-cruiser` can carry the same import rules beside any linter.
- **The project already uses `dependency-cruiser` for import rules:** put these rules there. One tool for import rules per project.

## Staging in a retrofit

1. Install with `severity: 'warn'`. The build and CI keep passing.
2. Record the warning count and set the lint script to `eslint . --max-warnings <count>`. New violations now fail lint while old ones remain.
3. Lower the number in the commit of every step that removes warnings.
4. When a group reaches zero, set it to `'error'` through `overrides` in that same commit.
5. When all three are errors, drop `severity` and `--max-warnings`.

## Approved exceptions

Switch the rule off for the named file only, in the project's `eslint.config.js`, after the `architecture()` block, with the exception's ID:

```js
// FA-EX-003: legacy report screen, approved 2026-11-22. See docs/frontend-migration.md
{ files: ['src/features/reports/presentation/views/LegacyReport.vue'], rules: { 'max-lines': 'off' } },
```

Never use a blanket disable, and never add an exception the person has not approved.
