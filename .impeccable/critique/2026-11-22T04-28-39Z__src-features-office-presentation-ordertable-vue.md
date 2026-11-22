---
target: office desk order table
total_score: 27
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
target_identity: "file:/Users/klondono/Stellara/distributor-order-portal/src/features/office/presentation/OrderTable.vue"
target_fingerprint: "sha256:ca4f10f1c5459d2cc1bfd513b8d9d2ef3d236b1734bfaa4450c610682e12517d"
target_path: /Users/klondono/Stellara/distributor-order-portal/src/features/office/presentation/OrderTable.vue
timestamp: 2026-11-22T04-28-39Z
slug: src-features-office-presentation-ordertable-vue
---
Method: dual-agent (A: design review · B: detector + browser), isolated browser contexts

## Design Health Score: 27/40
1 Visibility 3 (Confirm all shows only on its button; rows stay active) · 2 Real world 3 ("Revisar" tab and button) · 3 Control 3 (no keyboard Undo) · 4 Consistency 2 (actions and statuses in one column; row Review vs pane Confirm without price; failure looks like success) · 5 Error prevention 2 (Enter confirms an order not in the view) · 6 Recognition 3 · 7 Efficiency 3 (first ↓ skips row 1) · 8 Minimalist 3 · 9 Recovery 3 · 10 Help 2 (late but priced order in Needs a look unexplained)

## Specificity
Built for a distributor's office. Detector: 0 findings in 5 files (regex-only on .vue) and 5 browser passes (Ready with Confirm all, dark, worst Spanish with Confirmar sin precio, 1024, notice).

## Priority issues
1. [P1] Enter confirms an order not in the current view (DeskInbox.vue selectedReference keeps ?order= across views; Enter accepts body); Enter not blocked during Confirm all; row Confirms enabled during batch. Fix: reselect view[0] on view change; Enter acts only on an order in view; block during batch. /impeccable harden
2. [P1] 1024: location column collapses (sender unreadable); worst Spanish still scrolls sideways, Revisar clipped. Fix: notes wrap, total shrinks first. /impeccable adapt
3. [P2] Failure notice same as success (ConfirmNotice.vue bg-ink both). Fix: problem colour, role=alert. /impeccable harden
4. [P2] Pinned pane header too tall (~250px worst) and covers the warning after Review. Fix: collapse to one line when pinned; scroll-margin. /impeccable layout
5. [P2] Status column under All mixes actions and chips; Confirmed view chips redundant. Fix: actions only; status chip elsewhere under All. /impeccable clarify

## Persona red flags
Keyboard: first ↓ skips row 1; no Undo key; Enter during Confirm all. First-day hire: late+priced in Needs a look unexplained; Review vs Confirm without price; ignores hint. Spanish: Revisar tab/button; "Prod."; Reintentar vs Inténtelo de nuevo.

## Minor
Focus lost after Confirm all when open order not in batch; batch notice lacks names; dead "Confirm 1" copy; old confirmed orders show actionable-looking amber note; empty Ready leaves pane "Choose an order".

## Questions
Late as its own view? Summary-first desk? Remove Confirm without price on desk?
