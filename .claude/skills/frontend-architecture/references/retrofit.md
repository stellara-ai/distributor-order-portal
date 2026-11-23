# Retrofit mode: bringing an existing app into these rules

Assess first. Then one small, reversible step at a time, each proven by the app's own checks. There is no step that rewrites the app at once; refuse to do one, and say why.

**If the project has a migration file** (`docs/frontend-migration.md` or `FRONTEND-MIGRATION.md`), read it first and resume at its next step. Do not assess again unless asked.

## Stage 1: assessment (changes nothing)

Leave `git status` exactly as you found it.

1. **Starting state.** Run the app's own build, type check, tests and lint, and record the results. A check that fails before you start is recorded as failing; it is not yours to fix unasked, and it limits what later steps can prove.
2. **Map the folders.** Show how the app's current folders map onto the house layers, and ask the person to confirm before going on. A common starting point:

   | Today | Becomes |
   |---|---|
   | `src/views`, `src/pages` | `features/<name>/presentation/views` |
   | `src/components` | `features/<name>/presentation/components`, or `shared/ui` when several features use it |
   | `src/api`, `src/services` | `features/<name>/data`, with the client itself in `shared/api` |
   | `src/stores`, `src/store` | `features/<name>/state`, or the query layer when it holds server data |
   | `src/composables`, `src/hooks` | `features/<name>/data` when they fetch; otherwise beside what uses them, or `shared/lib` |
   | `src/utils`, `src/lib` | `shared/lib`, or a feature's `model/` when only it uses them |
   | `src/types` | each type to the `model/` of the feature that owns it |
   | `src/router`, `main`, `App` | `app/` |

   Name the features you see (by route and by the nouns in the code) and which files belong to each. Files you cannot place go in an "unplaced" list, not in a guess.
3. **Dry run of the lint rules.** The rules key on the target folders, so before any move the run mostly says "this file is not in a feature". That count is the size of the move work. To see the real import problems, copy `assets/eslint.architecture.js.tmpl` to a temporary folder outside the project, as `eslint.architecture.js`, set its `boundaries/elements` patterns to the current folders as mapped in step 2, and run ESLint with `--config` pointing at it. Nothing is written in the project.
4. **Review.** Run `review-checklist.md` for what lint cannot see.
5. **Safety net.** Name the test runner. For each feature, list which of its files a test reaches (follow imports from the test files) and which none does.
6. **Report**, in chat:

   | Violation type | Count | Size | Covered by tests | Order |
   |---|---|---|---|---|
   | Files outside a feature | files | S, M or L | yes, partly, no | |
   | Network call outside the data layer | places, files | | | |
   | Cross-feature import | imports, files | | | |
   | Server data copied into a store | stores | | | |
   | View and component mixed | files | | | |
   | Size signal | files | | | |

   - **Size** comes from the files a fix touches and how many other files import them: small is up to about 5 files with few importers, large is more than about 20 or anything imported across the app. Give no time estimates.
   - **Order**, by default, adjusted to what you found and with the reason for each change:
     1. Lint rules on as warnings; baseline and ratchet recorded.
     2. Missing safety-net tests for the first feature.
     3. Network calls out of components into a data layer. Mechanical, high value.
     4. Folder moves, one feature at a time, starting with the features that fewest others import.
     5. Cross-feature imports.
     6. Server data out of stores into the query layer. The riskiest, so last, and one store at a time.
     7. Component splits only where the code is being changed anyway. Propose the rest as exceptions.
   - Also list: what you could not place, anything that looks cheaper to leave as an exception, and every check from step 1 that was already failing.

**Stop here.** Write the migration file only when the person approves the report, from `assets/migration-template.md`, at `docs/frontend-migration.md` when a `docs/` folder exists and otherwise `FRONTEND-MIGRATION.md` at the root. That commit holds the migration file only.

## Stage 2: migrate in steps

Work on a branch. Push nothing unless told to.

**A step is one feature or one violation type, and one commit.** Before starting a step, say what it will move or change.

For each step:

1. **Safety net.** List the files in the step that no test reaches. Propose the least that would catch a broken move, usually one render test for the view or one end-to-end test for the flow, pinning today's behaviour, bugs included. Wait for a yes. If the project has no test runner, say so and propose one; that is a new dependency, so ask. If the person declines tests, do the step only on their explicit say-so and mark it "untested move" in the migration file.
2. **Before.** Run build, type check, tests and lint. Record the warning count.
3. **Do one kind of thing.**
   - A **move** is `git mv` plus the import paths that must change, and nothing else. No renamed symbols, no reformatting, no fixes noticed on the way: note those for a later step.
   - A **change** (extracting a data composable, replacing a store with a query, splitting a component) is its own step, after the move.
4. **After.** Run the same four checks. All must pass as they did before, and the warning count must not have risen.
   - **When a move raises the count.** Lint sees more of a file once it is in a feature folder, so a pure move can reveal violations that were already there (a store read, a cross-feature import, a size signal). Nothing new is broken. Do not commit it on your own judgement: undo the move, tell the person which existing violations it reveals, and ask whether the ratchet may rise by that number for this one step. On a yes, redo the move, raise the number in the same commit and record the reason in the migration file.
   - **When safety-net tests raise the count.** A test file added beside code that is not in a feature yet counts as one more file outside a feature. Say so before adding it; the count comes back down when its feature moves.
   - **A test or comment that says a file must not move** (another system reads it by path, for example) is a reason to leave it and ask, not something to work round or delete.
5. **If a check fails,** revert the step (`git restore` and `git clean` on what the step touched, or `git reset --hard` to the step's start when the tree was clean) and report what failed. Do not fix forward into a larger change. Propose a smaller step or a missing test instead.
6. **Commit** the step together with the updated migration file (step marked done with its commit, the new ratchet number, any rule promoted) and the lowered `--max-warnings`.

## Enforcement during migration

Follow "Staging in a retrofit" in `lint-boundaries.md`: warnings first, a `--max-warnings` ratchet so new code is held to the rules from the first day, each rule group promoted to an error in the commit that clears it.

In step 1 of the order, merge the config into the project's existing ESLint flat config: add the import and the spread, change nothing else. The one other edit: if the project's linters or test runner pick up files under `.claude/` or `.agents/`, add both folders to their ignore lists first, and say so. Adding `eslint-plugin-boundaries` and the resolver is a dependency change: ask. If the project has an older config format or another linter, ask, and offer `dependency-cruiser` beside it.

## Exceptions

When clearing something costs more than it is worth, say so with the reason and propose an exception. Only the person approves one. Record it in the migration file's table with: an ID (`FA-EX-001`), the file or folder, the rule, the reason, the date approved and what would make it worth revisiting. Then switch the rule off for that file only, as `lint-boundaries.md` shows, so it does not count against the ratchet. Review mode skips recorded exceptions and reports the number.

## Client projects

In a project marked `mode=client` in its CLAUDE.md, the migration file, commit messages and code comments describe the rules and the work in plain terms. Do not paste text from this skill or its reference files into the repository.

## Nuxt and Next.js

Their routing folders are fixed by the framework. Assessment and review work with an adapted mapping (the routing folder plays the part of `app` and of `views`). Do not run staged migration on them without the person's agreement on the mapping first; say that this is outside what version 1 of this skill has been proven on.

## Ending a session

Leave the tree clean and the migration file current: what is done, what is next, the ratchet number, and anything waiting on the person. The next session starts from that file alone.
