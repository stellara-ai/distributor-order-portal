# Scaffold mode: from an empty folder to a working starter

The result is a project that runs, with the house layout, the one API client, the query and store set up, the import rules in lint as errors, and one small example feature (`notes`) that shows every rule followed. The templates in `assets/vue` and `assets/react` were built and run this way on 2026-11-22; copy them, do not rewrite them from memory.

Every template file ends in `.tmpl`, so that a project's linters and test runner do not mistake the installed skill for source code. **Drop the `.tmpl` suffix when copying:** `NotesView.vue.tmpl` becomes `NotesView.vue`.

## 1. Ask first, create nothing yet

Ask, in one message:

1. **Vue or React?**
2. **Confirm the stack**, or say what differs: TypeScript, Vite, TanStack Query, Pinia (Vue) or Zustand (React), the framework's router, Vitest, ESLint.
3. **Package manager.** npm unless told otherwise.

A different stack is fine: apply the six rules and adapt the templates, saying which parts are then untested. Do not guess an answer to any of the three.

Check what is already in the folder. Files from the skills install (`.agents/`, `.claude/`, `skills-lock.json`, `CLAUDE.md`, `.gitignore`) are expected and must survive. If there is any source code or a `package.json`, this is not an empty project: stop and use add or retrofit mode.

## 2. Create the base in a temporary subfolder

The official creators empty or refuse a folder that is not empty, so never run one in the project root. Run the creator's `--help` first; its flags change between versions.

- **Vue:** `npm create vue@latest -- --ts --router --pinia --vitest --eslint --bare scaffold-tmp`
- **React:** `npm create vite@latest scaffold-tmp -- --template react-ts`

Then move everything from `scaffold-tmp/` into the root and delete `scaffold-tmp/`:

- A file that already exists in the root is kept. For `.gitignore`, append the creator's lines that are not already there. Never overwrite `CLAUDE.md`.
- Set `"name"` in `package.json` to the project folder's name, in lowercase with hyphens.

## 3. Install

`npm install`, then:

- **Vue:** `npm i @tanstack/vue-query` and `npm i -D eslint-plugin-boundaries eslint-import-resolver-typescript`
- **React:** `npm i -D typescript@~6.0` (why: `react.md`, "Lint"), then `npm i react-router @tanstack/react-query zustand` and `npm i -D vitest jsdom @testing-library/react @testing-library/dom eslint typescript-eslint eslint-plugin-boundaries eslint-import-resolver-typescript`

If an install fails on a peer dependency, read the error and report it. Do not force it with `--force` or `--legacy-peer-deps`.

## 4. Apply the house layout

1. Delete the creator's sample source: everything under `src/`.
2. Copy `assets/<framework>/src/` to `src/`, dropping `.tmpl` from every file name.
3. Copy `assets/eslint.architecture.js.tmpl` and `assets/eslint.architecture.d.ts.tmpl` to the project root as `eslint.architecture.js` and `eslint.architecture.d.ts`, contents unchanged.
4. Point `index.html` at the new entry: `/src/app/main.ts` (Vue) or `/src/app/main.tsx` (React). In the same file, set the viewport meta tag to `width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content` (rule 6).
5. Wire the lint rules:
   - **Vue:** in the creator's `eslint.config.ts`, add `import { architecture } from './eslint.architecture.js'` and, as the last entry, `...architecture({ framework: 'vue', tsconfig: './tsconfig.app.json' })`.
   - **React:** copy `assets/react/eslint.config.js.tmpl` to the root as `eslint.config.js`. It runs the architecture rules only; oxlint, which the template ships, covers the rest.
6. **React only:**
   - Make `vite.config.ts` match `assets/react/vite.config.ts.tmpl`: the `@` alias and `test: { environment: 'jsdom' }`, with `defineConfig` imported from `vitest/config`.
   - Add `"paths": { "@/*": ["./src/*"] }` to `compilerOptions` in `tsconfig.app.json`.
   - Set the scripts: `"lint": "oxlint && eslint ."`, `"type-check": "tsc -b"`, `"test": "vitest run"`.
7. **Vue only:** add `"test": "vitest run"` to the scripts, beside the creator's `test:unit`.

8. **Keep the tools out of the installed skills.** This skill's templates end in `.tmpl` so tools skip them, but another installed skill may ship real source files. Exclude `.claude/` and `.agents/` from the project's tools anyway, before the first lint run:
   - ESLint: add `'.claude/**'` and `'.agents/**'` to the config's global ignores.
   - oxlint: add both to `ignorePatterns` in `.oxlintrc.json`.
   - Vitest: add both to `test.exclude`, after the defaults.

If the creator's output has changed so a step no longer applies (a renamed config file, a different default), adapt it and tell the person what differed.

## 5. Prove it

Run lint, type check, tests and build. All four must pass before going on.

Then prove the lint rules are live, because a resolver that reads the wrong tsconfig allows everything in silence: add one file in `src/features/notes/presentation/components/` that imports `api` from `@/shared/api/client`, run lint, see it fail on that import, and delete the file.

Start the dev server and check the notes page loads, a note can be added, and the search appears in the address bar. Say so if you could not run a browser.

## 6. Leave the rules in the project

`CLAUDE.md` already has a marked section from the skills install, with the rules summary. Below it (outside the markers), add a short "Commands" list for this project: install, dev, lint, type check, test, build.

In a project whose CLAUDE.md section says `mode=client`, write the rules a developer must follow in your own plain words and paste nothing from this skill or its reference files into the repository. The example feature and the lint config are fine: they show the rules applied.

## 7. Hand over

Report each check as pass, fail or not applicable. Say what the example feature shows and that it is meant to be deleted, together with `src/app/fakeApi.ts`, once the first real feature exists. Do not run `git init` or commit unless asked.

## What the example shows

| Rule | Where to look |
|---|---|
| 1. Folders and imports | `src/app/router.ts` imports `@/features/notes`, never deeper |
| 2. One data layer | `data/notesApi.ts` is the only caller of `shared/api/client.ts` |
| 3. Server state | `data/useNotes.ts`: the query and the mutation that invalidates it |
| 3. Client state | `state/noteDraft.ts`: an unsent note's text, kept across pages |
| 3. URL state | The search box in `NotesView`, held in `?q=` |
| 4. View and components | `NotesView` wires; `NoteForm` and `NoteList` only render, and `NoteList`'s test passes plain props |
| Pure rules | `model/note.ts` and its tests; the fake server checks the same rule |
