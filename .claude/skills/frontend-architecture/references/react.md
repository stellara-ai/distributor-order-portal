# React: where the house rules meet the framework

Read with the five rules in SKILL.md. If a React framework skill is installed, it decides how a component or hook is written; this file says only where each thing lives.

## The stack

React with TypeScript, React Router, Zustand, TanStack Query, Vite, Vitest with Testing Library. Fetch a library's current documentation before writing against it: React Router's import paths in particular change between major versions.

## What goes where

| Thing | Lives in | Notes |
|---|---|---|
| Route component | `features/<name>/presentation/views/*View.tsx` | Calls query hooks, store hooks, `useSearchParams`. Little markup of its own |
| Presentational component | `features/<name>/presentation/components/` | Props in, callbacks out. No `useQuery`, no store hook, no route hooks. A `Link` is fine |
| Component used by several features | `shared/ui/` | Same restrictions as any component |
| API function (`listOrders()`) | `features/<name>/data/<name>Api.ts` | Calls `api` from `shared/api`, returns parsed model types |
| Query or mutation hook | `features/<name>/data/use<Name>.ts` | `useQuery` and `useMutation` live here, with the query keys |
| Zustand store | `features/<name>/state/` | Client state only |
| Types and pure rules | `features/<name>/model/` | No `react` import: a rule that needs a hook is not a model rule |
| Hook with no data access, used by one feature | Beside the view or component that uses it | Move to `shared/lib` at the second feature that needs it |
| Router, providers, `main.tsx` | `app/` | `index.html` points at `/src/app/main.tsx` |
| Tests | A `__tests__` folder beside the code | They count as part of the same layer for the import rules |

## State, in React terms

- **Server state:** `useQuery` in `data/`. No `useEffect` that fetches and calls `setState`; that is a second, worse cache. After a write, invalidate the keys the write changed.
- **Global client state:** a Zustand store in `state/`. Select the one value a view needs (`useDraft((draft) => draft.text)`), not the whole store. No React context used as a store for values that change often.
- **URL state:** `useSearchParams` in the view, written with `{ replace: true }` for something typed into a field.
- **Local state:** `useState` in the component. Derive what can be derived during render; do not mirror props or query data into state.

## React-specific notes on the rules

- **Rule 4 and hooks:** a component may use `useState`, `useId`, `useRef` and its own small hooks. What it may not do is reach for data: no query hook, no store hook, no route hook.
- **Context:** fine for something that rarely changes and that `app` provides (theme, the signed-in user's ID). It is provided in `app/` and never a way round rule 1.
- **Server components and Next.js:** the `app/` routing folder is fixed by the framework and plays the part of `app` and of `views`. Keep `features/` and `shared/` as they are, and map the folders in the lint config. Retrofit on Next.js is assessment and review only until the person agrees a mapping.
- **Lint:** the Vite React template ships TypeScript 7 and oxlint. The ESLint TypeScript parser does not yet support TypeScript 7 (checked 2026-11-22: it needs below 6.1), so scaffold pins TypeScript to `~6.0` and runs ESLint for the architecture rules only, beside oxlint. When the parser supports 7, drop the pin.

## Adding a feature

1. Name it after what the person does (`orders`, `invoices`), not after a screen.
2. Create only the folders it needs. A feature with no client state has no `state/`.
3. Work up from the bottom: `model/` types and rules (test first), then `data/`, then the view, then components.
4. Export the route component, and anything else `app` needs, from `index.ts`. Add the route in `app/router.ts`.
5. If it needs something another feature owns, stop: move that thing to `shared`, or let `app` pass it in.
6. Run lint, type check and tests.
