# Vue: where the house rules meet the framework

Read with the five rules in SKILL.md. How a component, composable or store is written comes from `vue-best-practices` and `vue-pinia-best-practices`; this file says only where each thing lives and where those skills' examples must not be copied.

## The stack

Vue 3 with `<script setup lang="ts">`, Vue Router, Pinia, TanStack Vue Query, Vite, Vitest. Fetch a library's current documentation before writing against it.

## What goes where

| Thing | Lives in | Notes |
|---|---|---|
| Route component | `features/<name>/presentation/views/*View.vue` | Reads queries, stores, `useRoute`. Little markup of its own |
| Presentational component | `features/<name>/presentation/components/` | `defineProps`, `defineEmits`, `defineModel`. No `useQuery`, no `useXStore`, no `useRoute` |
| Component used by several features | `shared/ui/` | Same restrictions as any component |
| API function (`listOrders()`) | `features/<name>/data/<name>Api.ts` | Calls `api` from `shared/api`, returns parsed model types |
| Query or mutation composable | `features/<name>/data/use<Name>.ts` | `useQuery` and `useMutation` live here, with the query keys |
| Pinia store | `features/<name>/state/` | Setup-store form. Client state only |
| Types and pure rules | `features/<name>/model/` | No `vue` import: a rule that needs `ref` is not a model rule |
| Composable with no data access, used by one feature | Beside the view or component that uses it | Move to `shared/lib` at the second feature that needs it |
| Router, plugins, `App.vue`, `main.ts` | `app/` | `index.html` points at `/src/app/main.ts` |
| Tests | A `__tests__` folder beside the code | They count as part of the same layer for the import rules |

## State, in Vue terms

- **Server state:** `useQuery` in `data/`. Pass a reactive key (`queryKey: ['orders', locationId]` with a ref or getter) so the query follows its inputs. After a write, invalidate the keys the write changed.
- **Global client state:** a Pinia setup store in `state/`. If it would hold something fetched, it is in the wrong place.
- **URL state:** read with `useRoute().query`, write with `router.replace`, as a writable `computed` in the view. `replace`, not `push`, for something typed into a field, or the back button fills with keystrokes.
- **Local state:** `ref` in the component.

## Where the Vue skills' examples disagree with the rules

Those skills are right about how Vue works. Several of their examples put things in places these rules do not allow. The rules win:

| Their example | Here |
|---|---|
| `fetch` or an API module called from a component, a watcher, `onMounted` or a route guard | The call lives in `data/`; the view uses the composable |
| A Pinia action that fetches and stores the result; "use Pinia for any non-trivial app" | Pinia holds client state only. Server data stays in TanStack Query |
| A small component reading a store directly | A component in `components/` imports no store. The view reads it and passes values down |
| URL state mirrored into a store ("hybrid") | The URL is the only home |
| An axios instance provided app-wide and injected into components | One client in `shared/api`, imported only by `data/` |
| "Always use `shallowRef` for primitives" | Use `ref` |
| `<style scoped>` as the default | Follow the project's styling approach |

Their code examples are illustrations, not templates: some are untyped, some do not compile, and some name options that do not exist. Type them strictly and check the imports before reusing one.

`vue-best-practices` says to treat file length as a review signal, not an extraction threshold. Rule 4 agrees: the numbers prompt the question, cohesion decides.

## Adding a feature

1. Name it after what the person does (`orders`, `invoices`), not after a screen.
2. Create only the folders it needs. A feature with no client state has no `state/`.
3. Work up from the bottom: `model/` types and rules (test first), then `data/`, then the view, then components.
4. Export the route component, and anything else `app` needs, from `index.ts`. Add the route in `app/router.ts`.
5. If it needs something another feature owns, stop: move that thing to `shared`, or let `app` pass it in.
6. Run lint, type check and tests.
