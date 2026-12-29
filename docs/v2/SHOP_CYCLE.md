# Shop cycle, budget guard and layout fix

Branch: `feat/shop-cycle`. Written before any code, 29 Dec 2026.

## What already exists (so it is not rebuilt)

- The shop list is grouped by aisle and each row can be ticked (`grocery.byAisle`, `checked`).
- "Groceries done" puts the ticked items into the pantry (`stockPantryFromShop`) and marks the week bought.
- "In the kitchen" is the pantry view. "Ran out" and "Running low" exist (`markPantry`).
- Logging a meal takes its ingredients out (`consumeIngredients`); un-logging puts them back. Home meals come out of the freezer ledger (`home_stock_log`).
- Every shop after the first is planned in till mode (`options.steady`) from what is left in the pantry, and `till-check` asserts it is at or under £65.
- "Skip" on a row removes the ingredient and rebuilds the unbought week without the meals that use it (`excludeIngredients`).
- Day 0 of a plan is the delivery day, and `fitsDay` / `lateOn` keep perishables inside their shelf life.

## 1. Budget bug

**Symptom.** The first-shop card showed "Per week £72.30" against the £65 budget.

**Rule.** `generateWeek` must never return a plan whose weekly cost is over the cap. Today it falls back to "best of a bad lot" when no candidate fits, and the final fallbacks (`cheapestWeek`, the salvage passes) can still end over.

**Fix.** Add a last guard at the end of `generateWeek`, `fitToCap`. While the weekly cost is over the cap:
1. Swap the meal with the biggest saving for a cheaper one that keeps the plan's rules (dislikes, pins, 3+ different lunches and dinners, shelf life). Same rules as the swap refusal in the Plan tab.
2. If no swap saves money, drop the meal with the highest marginal cost. A dropped meal becomes an open slot, the same mechanism as "eating out" (invariant 12), so no later pass can fill it and its ingredients leave the list. It is flagged `dropped: true` and shown as "Dropped to stay in £65".
3. Never drop breakfast or a pinned meal first. Stop as soon as it fits.

Protein stays the priority: among equal savings, drop or swap the meal that costs the least protein.

**Freezer nudge.** When the freezer has 0 varieties, the Shop card shows: "Add your home meals in Freezer. They bring the plan down." It links to the Freezer tab.

**First-shop card.**
- Label: "First shop, includes stock-up".
- Show the till total, and the per-week figure against £65.
- No red over-budget bar against the till. The bar compares per-week to £65 only. On the first shop the till can reach about £90; I treat that as an expectation to report, not a limit that drops meals. `shop-cycle-check` prints the first-shop till and flags anything above £90.
- Later shops: till against £65, as now.

## 2. Shop cycle

```
 SET UP        pick the DELIVERY date -> plan built from that date
    |
 ORDER         list grouped as Ocado groups it; tick items into the basket
    |            per item: Substituted (note, stays on the list)
    |                      Not available (meals that need it are re-planned)
 DELIVERED     one button: everything ticked -> "In the kitchen",
    |            with quantity and delivery date
 DURING WEEK   log a meal -> ingredients leave the kitchen
    |            home meal -> freezer ledger
    |            "Ran out" -> that item goes to zero
 NEXT SHOP     pick a delivery date -> plan from what is left in the
                 kitchen and freezer -> list only what is missing
                 -> till at or under £65
```

### Set up (new)
- The first-shop screen gets a date picker, labelled "Delivery date". The plan, the shelf-life sequencing and the "use by" order all start from that date (it becomes `week_start` and the anchor; no new column).
- The same picker is used for every later shop, defaulting to today. "I'm shopping today" becomes "Plan a shop" with the date.
- Stock-up items (cupboard and freezer tier) appear on the first shop only, then only when the kitchen says they are low or out. This already follows from the pantry carry-over; `shop-cycle-check` asserts it.
- Nothing perishable is planned past its shelf life counted from delivery. A check runs 200 random delivery dates and asserts it for every plan.

### Order (small change)
- Row actions become: tick (in basket), Substituted, Not available. "Have it" and "Skip" stay.
- Substituted: row stays ticked with a "substituted" tag and an optional note. It still goes into the kitchen on delivery, because something arrived.
- Not available: the row is un-ticked and tagged, and the unbought week is rebuilt without the meals that need it, using the existing `excludeIngredients` path. The list and card totals update.
- These marks are per week and kept on the device, like "Skip" today. No migration.

### Delivered (replaces "Groceries done")
- One button, "Delivered". It stocks the pantry with every ticked item, each stamped with the delivery date (`pantry.purchased_on`, a column that already exists), writes the shop row, and marks the week bought under the delivery date.
- If the delivery date differs from the planned one, the week is re-keyed to the real date and the plan's day labels are shifted to match.
- "In the kitchen" shows quantity and date for each item.

### During the week and next shop
- Verified, not rebuilt: logging, un-logging, home packets, "Ran out", settle-up at the next shop. Gaps found while testing get fixed here.
- Next shop uses till mode with the kitchen and freezer counts as `leftovers`.

### Migration
Proposed: none. Delivery date reuses `weeks.week_start`; stock dates reuse `pantry.purchased_on`; order marks stay on the device. If the live pantry table lacks `purchased_on`, `setPantryItem` already falls back to the core columns; I will check the live schema before relying on it and propose a one-line migration only if it is missing. Nothing is run against Supabase without your say-so.

## 3. Layout

**Symptom.** A grey band at the top and a blank white strip under the tab bar in the installed PWA.

**What is there now.** `viewport-fit=cover`, `env(safe-area-inset-*)` on the scroll area and tab bar, a navy `.cap` strip, `black-translucent` status bar, and a half navy, half pale gradient on `html` and `body`.

**Plan.**
- Reproduce first in the iPhone simulator if Xcode is installed, otherwise at 390x844 with safe-area insets forced (top 47px, bottom 34px) so the bug is seen before it is fixed.
- Paint the root (`html`, `body`, `#root`) with one flat page colour so nothing shows through at the bottom edge, and let the tab bar extend its own background through the bottom inset instead of leaving the gradient visible.
- Keep the top strip navy through the inset, set on the header itself rather than on a floating overlay, so it cannot drift from the status bar.
- Check `theme-color` and the status-bar style against the page behind it. `black-translucent` is right for a navy top; iOS only re-reads it when the app is re-added to the home screen.
- Screenshots before and after, sent to you before merging.

## Checks and numbers

Run first on the branch, unchanged: `npm run meals`, `home-plan-check`, `till-check` (full `npm run check` before merge). Then new `scripts/shop-cycle-check.mjs`:
- weekly cost never above £65 across many first-shop plans, 0 home meals and 4 home meals a week
- first-shop till (reported, flagged above £90)
- shelf life from a random delivery date
- stock-up items only on the first shop, then only when low
- "not available" re-plan removes the meals and keeps the cap
- kcal and protein reported per day

The numbers go into the reply that reports back, for 0 home meals and 4 a week.

## Calls I made (override any of them)
1. £90 on the first shop is reported, not enforced.
2. A dropped meal is an open slot, not an eating-out mark.
3. Substituted and not-available marks stay on the device, not in Supabase.
4. The delivery-date picker also serves later shops, defaulting to today.
