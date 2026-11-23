---
target: chef ordering flow, second pass
total_score: 25
max_score: 40
na_heuristics: 
p0_count: 1
p1_count: 3
target_identity: "file:/Users/klondono/Stellara/distributor-order-portal/src/features/ordering/presentation"
timestamp: 2026-11-23T14-27-55Z
slug: src-features-ordering-presentation
---
Method: dual-agent (A: design review · B: detector + browser), isolated browser contexts; main findings rerun by the parent ("verified"). Second pass, compared with 2026-11-22T15-09-21Z.

## Design Health Score: 25/40 (last 29)
1 Visibility 2 (send status about 1,200 px above the chef) · 2 Real world 3 (request has no unit) · 3 Control 2 (no undo for a removed line; Review's Back always Your usual) · 4 Consistency 3 (11, 12, 11 products for one order) · 5 Error prevention 2 (open pad takes digits typed elsewhere) · 6 Recognition 3 (no line amounts on phone review; search forgotten) · 7 Efficiency 3 (Usual 1 tap, keypad 4) · 8 Minimalist 3 (246 px chrome before first row) · 9 Recovery 2 (history and sent load forever offline) · 10 Help 2 (nothing says Usual is tappable)
Lower because this pass tested deeper; the earlier fixes hold.

## Last report's findings
Fixed: edit after failed send (P0), failed send after reload (P1, in code), same-day warning (P1; confirm sheet drops it). Settled otherwise by the owner: Your usual at zero (tappable Usual). Open: glare (stepper borders 1.25:1 light, 1.45:1 dark), request unit, history heading sizes, location truncated and Usual header misaligned at Largest. Partly: offline loading (fixed on lists and Review, not history or sent).

## Design specificity
Specific in behaviour (Usual, register keypad, Ask the office, send lock); plainer in looks. Detector: source scan 0 findings in ordering/presentation and src/shared. In page: flat-type-hierarchy on phone history (real, 14 px h2 over 16 px h3); first-viewport-column-overflow on two desktop lists (false positive).

## Strengths
Usual, stepper and keypad on one row with no phone/tablet target under 44 px; the send lock; text contrast (no enabled text at rest under 4.5:1, 3:1 large, in any theme).

## Priority issues
1. [P0] Open number pad takes typing from other fields (src/shared/NumberPad.vue:28). Verified: note "Deliver before 10, gate 25" becomes "Deliver before , gate " and Romaine 1,025. Also search and settings dialog. Phone on-screen keyboards untested. Predates the migration; office line editor shares the pad. Fix: ignore keys aimed at a field, button or dialog; close the pad when focus leaves its row. /impeccable harden
2. [P1] Send outcome off-screen (OrderLayout.vue notices). Verified: "Not sent yet" at y=-1160 while the bar shows "Send another". Fix: show the state in the fixed order bar and the desk panel until resent or closed. /impeccable harden
3. [P1] "Nothing is lost" fails twice. Verified: a second tab overwrites the first tab's draft; /order/history and /order/sent opened offline never stop loading (queries wait on a session that failed; HistoryView.vue:93, SentView.vue:28). Fix: reread the draft on storage change; treat a failed session as failed, Try again, reload on reconnect. /impeccable harden
4. [P1] Total under the button at larger text (OrderBar.vue:33-52). Verified at 360 Largest: -10 px at $5,852.00, -30 px at $12,551.00; 360 Large -10 and 390 Largest -16 at $12,551.00. Fix: stack total over a full-width button at Large and Largest. /impeccable adapt
5. [P2] Search forgives nothing and loses place (search.ts:9-13, ReviewView.vue Back). Verified: mozarella, tomatos find nothing and offer an unpriced request. Search lost on leaving; Back goes to Your usual. Fix: tolerate misspellings, "Did you mean" above Ask, Back to the originating list (search in the URL is Part B, B3). /impeccable harden

## Cognitive load
2 of 8 fail: minimal choices (6 days, 5 pills, 11 settings options), working memory. Peak: Usual tap and "The office has your order". Valley: a dropped send.

## Persona red flags
Casey: pad keys move y=247-490 over 12 rows; minus at 1 on Review deletes with no undo; 360 px shows 3 products EN, 2 ES, 1 at Largest. Riley: Order again drops requests; location change on sent says not in list; 12345 becomes 1,234. Sam: focus to body after Done, Usual, minus to zero, send; day radios ignore arrows; every title "Order Portal"; 12 of 80 Tab stops behind the bar.

## Minor
Replace dialog focuses Replace and can say "Your order has no products". Page scrolls behind dialogs. Duplicate names: Order again x7; two Whole milk rows. Keypad smooth scroll ignores reduced motion. Price and Usual overlap 4.5 px at 360 Largest worst case. Violet bar flash 0.4 s.

## Questions
Change or cancel until the office confirms? A docked pad with Next product? A one-time hint for Usual?

## Limits
No real phone, on-screen keyboard or screen reader; 27-product demo catalog; "Check again" not reached.
