---
target: chef ordering flow
total_score: 29
max_score: 40
na_heuristics: 
p0_count: 1
p1_count: 3
target_identity: "file:/Users/klondono/Stellara/distributor-order-portal/src/features/ordering/presentation"
timestamp: 2026-11-22T15-09-21Z
slug: src-features-ordering-presentation
---
Method: dual-agent (A: design review · B: detector + browser), isolated browser contexts. Persona: busy kitchen chef, one hand, interrupted, glare, Spanish-first.

## Design Health Score: 29/40
1 Visibility 3 (failed send forgotten after reload) · 2 Real world 3 (request without unit) · 3 Control 3 (Order again replaces silently) · 4 Consistency 3 (bar 2 products·1 request vs dialog Products 3) · 5 Error prevention 2 (edit after failed send lost; no same-day warning) · 6 Recognition 3 (Last not tappable) · 7 Efficiency 2 (no one-tap usual) · 8 Minimalist 4 · 9 Recovery 3 · 10 Help 3

## Specificity
Specific to kitchen ordering (Last column, keypad, location-named send, Ask the office). Weak spot is behaviour: Your usual starts at 0. Detector: placeholder 3.4:1 on review (fixed 13e2f1d); flat heading sizes on history (Upcoming/Past 14px over month 16px); desk sticky-panel overflow is a false positive.

## Priority issues
1. [P0] Edit after a failed send is lost: same submit key returns the first order (ReviewView.vue ~58-81, prototypeSource.ts ~56). Fix: lock while unresolved, or new key on change after failure and show the order held. /impeccable harden
2. [P1] Your usual starts at zero (UsualView.vue ~118-131, useOrder.ts quantityOf). Fix: Fill with last order; tap Last to copy. /impeccable distill
3. [P1] Failed send forgotten after reload; Review vs Your orders disagree. Fix: persist sent-unconfirmed with the draft; check on load. /impeccable harden
4. [P1] No warning for a second order the same day. Fix: "You already have order 1050 for Monday" with Add to it / Send separately. /impeccable harden
5. [P2] Glare: stepper borders ~1.2:1 (need 3:1); Last 4.83:1. Fix: darker borders; suggest high contrast at setup. /impeccable polish

## Persona red flags
Busy chef: wall of zeros; Last untappable beside minus; long Review (6 day tiles); Order again silent. First-time: empty Last column; cut-off 4th chip; offline cold start loads forever under "saved" banner. Spanish Largest: location truncated in top bar; ÚLTIMA header misaligned; ~3 products per screen.

## Minor
Sent screen lacks lines and next step; delivery day defaults without cutoff; requests lack unit; "Products ›" label; dark-mode green dim; test 48pt steppers.

## Questions
Prefilled usual? One-line delivery day with cutoff? Lock edits while a send is unresolved?
