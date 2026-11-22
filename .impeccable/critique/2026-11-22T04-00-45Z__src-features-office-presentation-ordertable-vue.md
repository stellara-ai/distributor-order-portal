---
target: office desk order table
total_score: 27
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
target_identity: "file:/Users/klondono/Stellara/distributor-order-portal/src/features/office/presentation/OrderTable.vue"
target_fingerprint: "sha256:bc71c9fb49aabb7c7d9c06d3cbc4f46cfd0d6ea6791a9d5d62f04f45b7c4aa4f"
target_path: /Users/klondono/Stellara/distributor-order-portal/src/features/office/presentation/OrderTable.vue
timestamp: 2026-11-22T04-00-45Z
slug: src-features-office-presentation-ordertable-vue
---
Method: dual-agent (A: design review · B: detector + browser), isolated browser contexts

## Design Health Score: 27/40
1 Visibility 3 (total hides unpriced) · 2 Real world 3 ("Revisar" twice in Spanish) · 3 Control 3 · 4 Consistency 2 (Confirm button vs Confirmed chip; three wordings for no price) · 5 Error prevention 2 (focus race; tab-past counts as reviewed) · 6 Recognition 3 · 7 Efficiency 3 (no bulk confirm) · 8 Minimalist 3 · 9 Recovery 3 (failure doesn't say why) · 10 Help 2

## Specificity
Built for a distributor's office. Detector: 0 findings in 4 files (regex-only on .vue) and 4 browser passes (1280, dark, worst Spanish with amber line, 1024).

## Priority issues
1. [P1] Focus moved after confirm finishes (DeskInbox.vue confirm(): focusRow after await) can confirm the wrong order; Enter not blocked while confirming. Fix: move focus only if still on the confirmed row/body/notice; ignore Enter while confirming. /impeccable harden
2. [P1] Total omits unpriced lines silently (OrderTable.vue ~149, OrderDetail.vue ~184). Fix: "$280.45 + 1 no price" until priced. /impeccable clarify
3. [P2] 1024 Spanish worst data: table 609 in 598, Revisar clipped. Fix: wrap date or tighten Total for huge amounts. /impeccable adapt
4. [P2] "Revisar" = filter and button; Confirm button and Confirmed chip both green in one column. Fix: "Por revisar"; neutral chips. /impeccable clarify
5. [P2] Pane loses context: scroll-on-select hides delivery day, Late, warning; pinned header ~250/700 with long names. Fix: day + Late in header; clamp location; scroll only on Review/Enter. /impeccable layout

## Persona red flags
Keyboard: focus race; double Enter while confirming; no filter/Undo keys; 2 Tab stops per row. First-day hire: understated total; overlapping counts (To confirm 6 includes Needs a look 2); tab-past flips Review. Spanish: Revisar twice; "1 sin precio" vs "Sin precio aún"; clipped at 1024 worst.

## Minor
Notice covers rows; Products column from ~1295 not 1280; dark mode amber outshines green; redundant "New" in pane; failure doesn't say no connection; sender cut at 1024.

## Questions
Seen-counts-as-reviewed vs price or "Confirm without price"? Right action for late orders? Bulk "Confirm all clean (4)" with one Undo?
