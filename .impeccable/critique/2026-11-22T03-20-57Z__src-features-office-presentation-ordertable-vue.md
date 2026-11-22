---
target: office desk order table
total_score: 26
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
target_identity: "file:/Users/klondono/Stellara/distributor-order-portal/src/features/office/presentation/OrderTable.vue"
target_fingerprint: "sha256:0be411d341d5e4bf14464f1ba6e366e3c818efec90ce4aff675e3efe9bd22b00"
target_path: /Users/klondono/Stellara/distributor-order-portal/src/features/office/presentation/OrderTable.vue
timestamp: 2026-11-22T03-20-57Z
slug: src-features-office-presentation-ordertable-vue
---
Method: dual-agent (A: design review · B: detector + browser)

## Design Health Score: 26/40
1 Visibility 3 (faint selected row) · 2 Real world 3 ("New" means "open first") · 3 Control 2 (no undo on confirm) · 4 Consistency 2 (Status mixes Confirm buttons and New badges) · 5 Error prevention 2 (Enter confirms needs-a-look orders) · 6 Recognition 3 · 7 Efficiency 3 · 8 Minimalist 3 · 9 Recovery 3 · 10 Help 2

## Specificity
Authored for a distributor's office (order of work, Needs a look, Confirm › to next). Status column is the generic part. Detector: CLI 0 (regex-only on .vue, undercount); browser 1 low-contrast (Confirm text 4.4:1 on selected row tint).

## Priority issues
1. [P1] 1024 px: table 624 in 496 px pane, Status/Confirm off screen; Large text overflows at 1280 (pane fixed 30rem, DeskInbox.vue:121). Fix: pane minmax(22rem,30rem); drop Products below ~1180. /impeccable adapt
2. [P1] Enter confirms an order that needs a look (DeskInbox.vue:109). Fix: Enter jumps to first unpriced line/request; open scrolls to it. /impeccable harden
3. [P2] Status column mixes action and state; "New" misleads. Fix: unlabelled action column, Confirm or Review; badges only in Confirmed/All. /impeccable clarify
4. [P2] No feedback or undo on confirm. Fix: toast with location, day, Undo ~5 s. /impeccable harden
5. [P3] Selected row too faint; Confirm text 4.4:1 on tint. Fix: 3 px brand bar; darker text on tint. /impeccable polish

## Persona red flags
Power user: Enter on flagged; no jump to next flagged; confirmed rows vanish. First-day hire: "New" without Confirm unexplained; "Needs a look" vague. Spanish: "Prod." abbreviation; "Revisar" verb among adjectives; filter bar clipped at 1024.

## Minor
aria-selected on plain tr; past-due not marked late; empty state doesn't name filter; flat end when inbox clears.

## Questions
Does each row need its own Confirm? Should needs-a-look sort first within a day?
