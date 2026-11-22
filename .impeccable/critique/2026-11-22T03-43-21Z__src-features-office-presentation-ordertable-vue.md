---
target: office desk order table
total_score: 27
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 3
target_identity: "file:/Users/klondono/Stellara/distributor-order-portal/src/features/office/presentation/OrderTable.vue"
target_fingerprint: "sha256:d828ec025d6062ccaf5b63c5d899884e467d7cd42e08f7f261370b8ed4fc89c9"
target_path: /Users/klondono/Stellara/distributor-order-portal/src/features/office/presentation/OrderTable.vue
timestamp: 2026-11-22T03-43-21Z
slug: src-features-office-presentation-ordertable-vue
---
Method: dual-agent (A: design review · B: detector + browser), isolated browser contexts

## Design Health Score: 27/40
1 Visibility 3 (focus lost after Enter confirm) · 2 Real world 3 ("Revisar" is tab and button) · 3 Control 3 (Undo works) · 4 Consistency 2 (row Review vs pane green Confirm) · 5 Error prevention 2 (row Confirm active offline; late orders sink) · 6 Recognition 3 (Review scrolls header away) · 7 Efficiency 3 · 8 Minimalist 3 (permanent keyboard hint) · 9 Recovery 2 (row Confirm failure shows nowhere) · 10 Help 2

## Specificity
Authored for the office (words, order of work, Enter guard, Confirm/Review). Generic: segmented filters, permanent hint, status column mixing buttons and chips. Detector: 0 findings in files (regex-only on .vue) and in 3 browser passes (1280, 1280 with notice, 1024).

## Priority issues
1. [P1] Row Confirm can fail silently: active offline (OrderTable.vue ~149 vs DeskInbox.vue pane), failure only shown for the open order (DeskInbox.vue ~192). Fix: disable offline; show failure in the notice with Try again. /impeccable harden
2. [P1] Late unconfirmed orders sort last with no Late signal (inbox.ts byWork ~59-62). Fix: past-due first under To confirm, red "Late" note. /impeccable harden
3. [P1] Pane's green "Confirm ›" contradicts row "Review" for needs-a-look orders; mouse can confirm past unpriced line. Fix: big button goes to the line first, like Enter. /impeccable clarify
4. [P2] Review scrolls the order header and warning out of view; no lasting highlight after mouse click. Fix: sticky pane header; amber highlight on the line. /impeccable layout
5. [P2] Focus lost after keyboard confirm and after Undo (DeskInbox.vue confirm() selects but doesn't focusRow). Fix: focus next row. /impeccable polish

## Persona red flags
Keyboard: focus drops after Enter; no Undo key; no next-needs-a-look key; 12 Tab stops for 6 rows. First-day hire: Review vs Confirm ›; no Late; silent row failure. Spanish: "Revisar" tab and button; "Prod."; hint wraps.

## Minor
Notice covers last rows; faded "Confirming…" contrast; offline cold start stuck on Loading with zeros; missed delivery invisible under All; no order number in table.

## Questions
One Confirm per order? To confirm as a list or a deadline (group by delivery day, Late on top)?
