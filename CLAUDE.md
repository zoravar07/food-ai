# zofood

Personal meal planning + grocery app for one user (Zoravar). React + Vite frontend,
Supabase database, Gemini chat via a Vercel serverless function, deployed on Vercel.

## Run it

```bash
npm install
npm run dev          # frontend only — /api/chat will 404
vercel dev           # frontend + the chat function (needs `npm i -g vercel`)
```

Environment variables (`.env` locally, Vercel dashboard in production):
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` — safe in the frontend
- `GEMINI_API_KEY` — server-side only, never expose it to the browser

## Who it's for

19M, 185cm, ~72.5kg, trains 5x/week, wants a lean athletic build. Targets are
derived, not hardcoded: ~2440 kcal, ~170g protein, high potassium, moderate sodium.
Cooks fresh in a shared uni kitchen in London, ≤30 min, hates reheating leftovers.
Budget is a hard £65 a week at the Ocado checkout (set in Goals), measured on the till total with the pantry taken off, not an amortised cost; only the first shop may go over, for the cupboard stock-up. Every later shop is planned in till mode (`options.steady`, `scripts/till-check.mjs`). If £65 cannot hit protein and calories the plan shows the shortfall; the cap does not move.
Cooks ~90% of meals and eats out 1-2 times a week, but the planner plans all 21
meals. Eating out is marked per meal, never as a weekly setting (see "Eating out"
below). Induction hob, numbered 1-9. Goal is Recomp (-8%, 2,554 kcal,
170g protein): he trains 5x a week, is already lean and isn't trying to lose
weight. A 12% deficit was the third thing underfeeding him, after the old
top-up stops. Big foodie — lunches and dinners must
vary. Breakfast is the same granola bowl most days, by his choice.
Shops on Ocado. Buys no fresh fruit or veg: frozen and tinned only. Often has
no time to cook, so the library leans on assembly and microwave meals.
Microwave rice pouches only, never dry rice. Amoy wok noodle pouches (one per meal) are the other planner carb. Jason's sourdough for toast and
sandwiches. No tinned fish of any kind. No tinned pulses or tomatoes (coconut milk and passata stay), no sweet sauces, no peas.

Whey is a standalone shake, never mixed into food. Creatine daily (no calories).
Dislikes corn. Fruit once or twice a week, not daily (`FRUIT_PER_WEEK`).

## Architecture

```
src/lib/macroEngine.js         Mifflin-St Jeor targets + analyseDay()
src/lib/foodDatabase.js        ingredients, macros, `products` (his real Ocado
                               packs and prices), pack picking, staple costing,
                               kitchen measurements, shopping guidance
src/lib/mealPlanner.js         meal templates + week generation
src/lib/groceryListGenerator.js  derives the shop from the plan
src/lib/recipes.js             method + technique notes per template
src/lib/homeStock.js           freezer stock of home-cooked packets: counts, pace, rules
src/components/HomeStock.jsx   the Home tab
src/lib/engine/               v2 pattern meal engine (flavours, methods, parts). Not wired
                               into the planner yet. `npm run meals` shows what it makes
src/lib/store.js               every Supabase read/write, with in-memory fallback
src/lib/assistant.js           AI prompt + action parsing
src/lib/weeks.js               Mon–Sun week maths
src/App.jsx                    all UI (mobile-first, bottom tab bar)
api/chat.js                    Gemini proxy, keeps the key server-side
supabase_schema.sql            run in Supabase SQL editor
```

## How the planner works

`generateWeek(targets, budgetCap, attempts, options)` generates many candidate
weeks and scores them, then returns the best one that fits the budget. Scoring
penalises: going over budget (heavily), missing macro targets, repeated meals,
and using too many distinct ingredients.

`options` accepts:
- `pins` — standing rules, e.g. burgers every Friday
- `favour` — cravings/cuisine preferences
- `blocked` — templates containing disliked ingredients

Meal choice is weighted by **marginal cost**: what a meal adds to the week
given the packs already planned (`weekCostOf`). The second burger from a
4-pack is nearly free, so the planner reuses opened packs. Quick meals are
weighted up. Each template has `max` uses per week (granola bowl 7, burgers 4,
default 2).

Two totals come out of `buildGroceryList`: `estimatedTotal` is the till price
of this shop (whole packs), `weeklyCost` spreads cupboard and frozen staples
over the weeks they last. **The budget cap is measured on `weeklyCost`.**

**Order matters.** Meals are selected, then `enforceBudget` swaps expensive ones,
then top-up and trim passes adjust portions, then pins are re-asserted. Several
bugs came from passes downstream quietly undoing earlier work — if you add a pass,
check `pins` and `blocked` survive it.

## Invariants — these must always hold

1. The grocery list is DERIVED from the week's meals. An ingredient can never be
   used in a meal without appearing on the list.
2. Never exceed the budget cap. Prefer a slightly worse week that fits.
3. Never plan a disliked ingredient — including via budget swaps and fallbacks.
4. Standing rules survive budget optimisation.
5. Breakfasts stay ≤10 minutes.
6. Whey is never an ingredient in a dish.
7. Macro tracking counts what was ACTUALLY logged, starting from zero each day.
   Never show planned totals as if they were consumed.
8. The list buys whole packs and never less than the meals use (3% slack on
   weighed items).
9. Quantities shown to the user are kitchen-friendly (cups, slices, whole items),
   never raw grams alone.
10. Nothing is planned past its date. Week day 0 is delivery day; a product's
    `life` comes from Ocado's "Life Xd+" or from him. Non-freezable things
    (diced sweet potato, sourdough) never land after `life`; freezable ones
    (chicken, burgers, buns, naan) can, and the list says what to freeze.
    Packs with `opened` days are bought again if uses spread wider than that.
    `fitsDay` is the check every pass that moves meals must use.
11. At most `FRUIT_PER_WEEK` meals with fruit in them, across all slots.
12. Eating-out slots (`options.out`, meal `eatOut: true`) stay open through every
    pass: no swap, trim, rebalance or craving may fill one, and they beat a
    standing rule for the same slot. That day's targets come from `dayTargets`,
    which removes the share the missing meal normally carries. Slots are only
    ever the ones he marked on a meal card (`planOut` in App.jsx); the default
    is none.
13. Swaps keep at least 3 different lunches and dinners when any affordable
    option does; a swap that repeats a meal is the fallback, not the default.

## Validating changes

There's no test suite. Write a throwaway script and run many weeks:

```js
// check.mjs — run with `node check.mjs`
import { calculateTargets } from "./src/lib/macroEngine.js";
import { generateWeek, excludeDisliked, interpretRules } from "./src/lib/mealPlanner.js";
import { buildGroceryList } from "./src/lib/groceryListGenerator.js";

const tg = calculateTargets({ age:19, height_cm:185, weight_kg:72.5, sex:"male", training_days:5, goal:"mild_cut" });
for (let i = 0; i < 100; i++) {
  const w = generateWeek(tg, 65);
  const g = buildGroceryList(w);
  if (g.estimatedTotal > 65) console.log("over budget", g.estimatedTotal);
  // ...assert the invariants above
}
```

Today `npm run check` also runs `scripts/home-check.mjs` and `scripts/home-store-check.mjs`. It runs that matrix (default £68): `CAP=72`, `ANCHOR=2026-09-22`,
`DISLIKES=corn,avocado` and `PRICES=regular` (shelf prices, offers ended) are
the variants. 100+ iterations is the bar. Randomised generation hides bugs at low sample sizes —
several issues here only appeared 3 times in 40 runs.

## Things that broke the live app (Nov 2026), now guarded

- A paused Supabase project answers token refreshes with 540, which auth-js
  treated as a dead session and deleted. `authFetch` in store.js turns auth
  5xx/408/429 into network errors. A daily Vercel cron (`api/keepalive.js`)
  keeps the free project from pausing at all.
- Root shows the sign-in form only when no session is saved on the device
  (`hasSavedSession`). Saved-but-unreachable gets a retrying screen.
- `boot()` must work out the week from the profile and shop history it has
  just loaded, never from state: reading state there used the first render's
  anchor and saved a new plan on most launches. A failed boot writes nothing.
- The assistant has its own busy flag (`thinking`), so it can never grey out
  the planner. Model chain and test results are in api/chat.js.

## "I'm shopping today"

One button on the Shop tab (and the overdue banner). `shopToday()` in App.jsx:
builds a fresh plan from today and saves it with `store.startWeek` (status
active, no `shopped_at`), so the anchor moves immediately; then
`store.settlePantry` runs against the week that ended. Being *bought* comes
from `shopped_at` only, which "Groceries done" sets (`isShopped`). The anchor
comes from the newest active week; there is no first-shop-date setting.

`settlePantry`: meals of the ended plan with no log count as eaten (logged
eaten were already deducted; ate-out/skipped weren't cooked so stay in stock),
unless the plan ended more than 14 days ago, when nobody knows what was eaten.
Fresh rows older than their shelf life are removed (`shelfDays`); cupboard rows
never expire. Stock only ever dropped when he ticked a meal, so six weeks of
untouched plans once left a fully stocked kitchen on paper and a £15 list.

## Eating out

There is no weekly eating-out setting (the Goals section and the `eat_out` pref are
gone; old saved values are ignored). Every meal is planned. Two per-meal actions:
- "Ate out" on a card logs what he had (optional kcal and protein). The meal was
  not cooked, so `settlePantry` leaves its ingredients in stock and they net off
  the next shop list.
- "Eating out" on a coming meal (today or later) swaps it for `EAT_OUT` in that
  week's saved plan, so its ingredients drop off that week's shop list. Undo and
  "Put it back on the plan" reverse it. Marks are looked up by DATE
  (`plannedOutFor`), so rebuilding a week or starting a new one with
  "I'm shopping today" keeps them.
`npm run check` plans all 21 meals by default (`OUT=` env var tests open slots).

## UI (Bento, Dec 2026)

Light theme, tokens in `t` at the top of App.jsx (ink navy anchor tiles, violet
accent). Tab bar: Shop, Plan, Log (a normal tab that opens the log sheet), Freezer, Goals; the pantry is the
"Pantry" view inside Shop (`tab === "pantry"`). The app is one fixed frame
(`.app` position fixed, inset 0) with the page scrolling inside `.scroll`, so no layout
depends on 100vh or 100dvh. Safe areas use `env(safe-area-inset-*)`; the strip under the iOS
status bar is navy (`.cap`) because the installed app uses black-translucent.
Mockups of all three directions: `docs/v2/mockups/` (branch feat/ui-mockups).
Motion (Motion for React, `src/components/Motion.jsx`) is built except cook mode; the plan and what differs is in `docs/v2/MOTION_PLAN.md`. State always changes first, animation follows. Every moving piece has a `prefers-reduced-motion` fallback.
Icons: Egg z on navy `#171A4A`, full-bleed PNGs in `public/icons`, splash in `public/splash`. Yolk yellow lives only in the app icon.
Plain peas are gone from the food list and meals and are in the default dislikes; old saved plans are migrated on read (`migratePlan` in store.js). `hits()` in mealPlanner.js keeps a peas dislike from blocking chickpeas.
HTML, body and the frame's top strip are navy so nothing pale shows behind the iOS status bar; iOS reads the status-bar style only when the app is added to the home screen, so it has to be re-added after that setting changes.

## Fixed portions

Portions are units, never scaled up to hit calories. One rice pouch (250g) per meal, or 2 parathas,
or 1 wok noodle packet; chicken 200-250g (1.5-2 breasts from the 650g pack); mince 250g (half the
500g pack). `INGREDIENT_MIN_G` / `INGREDIENT_MAX_G` in mealPlanner.js hold them, and only a swap
the user asked for that cannot fit the cap may drop meat to `HARD_MIN_G` (150g chicken, 200g mince).
Carb scaling is breakfast only. The calorie gap is closed from breakfast, milk, yoghurt, PB,
sourdough and eggs (`CHEAP_FILLERS`); if the day is still short it shows short. check.mjs asserts it.
The Plan tab steps days with Prev/Next buttons; there is no swipe. Tab bar is a solid dock (flex child
of `.app`), Log sheets and the undo toast sit above it.

## Priorities and protein rules (Dec 2026)

In order: stay under £65, hit protein (170g), protein variety, then calories. The plan is NOT padded to
close a calorie gap: he eats about 2,500 a day and tops up with unplanned biscuits and chocolate, which he
logs from the one-tap Snack presets in Log. `topUp` only runs while protein is short.
Protein variety (`mainProtein`, `proteinCounts`, `fitsDay` in mealPlanner.js): at least 3 different main
proteins a week, none past 3 lunch/dinner meals (eggs 4, because five proteins cannot fill 14 meals),
chicken ~300g a meal so a 650g pack is two meals, never a third pack, prefer one. Salmon and prawns take
turns (one premium pack a week). Sauces: single-use stir-fry sachets (teriyaki, hoisin, mirin, ~£1) bought
only in a week a meal needs one; bottles only for soy, sesame oil, sriracha, oyster sauce, olive oil spray,
plus XO from home and honey for smoothies. Gnocchi and gochujang are swap-pool only (`optional`). Snacks are
ready to eat: pepperoni (18g a day, so one 130g pack a week), granola or yoghurt (swap pool, `optional`).
Pantry shows "Ran out" (red, its own section, goes on the next list) apart from "Running low" (amber).

## Ingredient list (Dec 2026)

Salmon is the whole 240g pack per meal; prawns are 200g, two meals per 400g bag (prefer the biggest raw
peeled king prawns at the lowest price per kg that week); edamame is M&S fresh (short life, planned early
in the week); noodles are one Amoy pouch per meal, two to a pack; XO sauce is `home: true` in `products`,
so it is never on the shop list and costs nothing. Burgers are Ocado Reduced Fat quarter pounders in Ocado
Large Seeded buns. Snacks are pepperoni only (30g a day, Ocado 130g pack). Coconut water is a category: the
cheapest 1L that week. The catalogue (`docs/v2/build_catalogue.py`, then `export_js.py`) and `foodDatabase.js`
move together. "Skip" on a Shop row (`skipShop` in App.jsx) takes the ingredient off that week's list and
rebuilds the draft without the meals that use it (`excludeIngredients`); it is per week, on this device.

## Hob settings

Recipe steps write `{key}` where a heat setting goes; `HOB` in recipes.js has
the label and starting level. These are estimates. His corrections live in
`hob_overrides` and apply per technique across all recipes.

## Known state

Re-anchored to real Ocado orders in Nov 2026. With his constraints (pouches,
fruit twice a week, no tinned fish, granola at a box a week) the lowest cap
that hits 2443 kcal and 170g protein in ~90% of weeks is £68 at current
offers and £72 at shelf prices (Estate Dairy and Warburtons buns are on
offer). Below ~£64 it falls off a cliff. The top-up runs each day to 100% of
its calorie and protein targets (it stopped at 92%, then 98%; neither had a
reason). Lunch can take two rice pouches and a 1,150 kcal ceiling, because one
pouch was the binding limit on a third of planned days. Granola stays at 50g:
that's his box-a-week rule, not a planner limit.

The old ~200 kcal gap had three causes, now fixed: the top-up stopped at 92%,
several meals had nothing to scale, and the only fillers were pouches and
granola. Sourdough, milk and peanut butter (~0.2p/kcal) are now fillers, and
the top-up runs after every trim so swapped days get it too.

Nutrition at £68: ~31g fibre, ~3,080mg potassium, ~5 portions of fruit and
veg a day. Saturated fat ~33g, above the ~30g guideline, mostly from the 10%
yoghurt he's chosen to keep.

## Home meals (v2, Jan 2027)

The start date is ONE app-wide setting (Goals, pref `start_date`, default 11 Jan, `windowFrom` in homeStock.js); it is not the shop delivery date. An old Freezer first day is moved into it at boot; the Freezer keeps only the last day. Today it gates home meals and the pacing to the end date, not the meal plan itself. `scripts/home-backtest.mjs` walks a first shop to 31 Mar with the real stock.

From 11 Jan to 31 Mar 2027 he eats dishes cooked at home from the freezer. A count is the SUM of its ledger
rows (`home_stock_log`), never a stored number. Dishes are 250 g packets; parathas are counted one by one.
Seed list and per-dish macros: `SEED` in homeStock.js (already inserted in the live DB).

- A home meal is 2 dishes + 2 parathas. `dietOf` (meat/veg) and `familyOf` come from the dish name (butter chicken and
  butter paneer share "butter", the two keemas share "keema"). Never two dishes of one family, never two meats. If no veg
  fits, one dish + a sweet potato side. After the parathas run out the carb is a jasmine rice pouch or naan, taking turns.
- The meal's `items` hold rice / naan / sweet potato, so they land on the shop list. Macros = dishes + items.
  `packetKcal` / `packetProtein` keep the dish part through `buildDayMeals`; day totals already include home meals.
- Default 3 home meals a week, max one a day, paced by `paceWeek` from the stock that is there and the weeks left, so the
  freezer lasts to the end of March. Weekly structure with 3 home meals: 11 cooked (`structureCaps(11)`: chicken 2,
  mince 2, burgers 2, salmon 1, prawns 1, eggs up to 3).
- `homePlanOptions` (homeStock.js) hands the planner `{counts, perWeek, weeksLeft, ordinal}`; the App subtracts packets
  already claimed by earlier planned weeks (`reservedHome`). `projectStock` / `runOutWarnings` feed the Freezer screen
  (run-out date, warning 14 days before parathas or any dish runs out).
- Stock changes (ate one off-plan, gave away, count edits) trigger `reconcileHome` in App.jsx: a planned, unlogged home
  meal whose dishes are gone becomes another valid pair or a cooked meal, he gets a toast. Logged meals are never touched.
  A changed pace also rebuilds an unbought draft (`paceOf` in `settingsSig`).
- "I ate it" on the card logs exactly its packets and items (`logHomeFood` mode "plan"); Clear/undo puts them back.
  "Change" opens `HomeMealSheet` (swap a dish, swap the carb, drop the second dish).
- Checks: `scripts/home-plan-check.mjs` (family rule, no meat+meat, pacing to 31 Mar, run-out warnings, reconcile, list,
  structure), `till-check.mjs` also chains weeks with the freezer.

## Shop flow, Freezer, cook time (Jan 2027)

- Shop tab: a "Food lasts until <date>" card (`foodLastsUntil` in `src/lib/lastsUntil.js`, drawn by `ShopFlow.jsx`), then the
  list. Segmented To buy / Pantry / Past shops. No ticking, no week arrows, no pre-shop checks.
- "Plan a shop" sheet: delivery date (native picker) and Regular / Full restock. Max 75% of the screen, scrolls inside
  (measured with real content: 390 to 434 px of a 633 px ceiling at 844 high). It says what the date means: matches,
  earlier (N meals still to eat carry in as pins, `carryPins`), later (`buildBridgeWeek`: the gap days are saved as a real
  plan keyed at the day after the old plan ends, shown in Plan as "Until the next shop" (week offset 0.5), freezer meals
  first, then simple meals from Pantry, never scaled; only a slot nothing can fill stays open and is warned about).
- A date still ahead while food lasts becomes the draft week (pref `next_shop`, offset 1 resolves through `wkStart` and
  `dayDate` in App.jsx) and the anchor stays. Anything else goes through `shopToday` and moves the anchor. The list is
  seven days from the delivery date minus Pantry (less what the current plan still holds for meals before that date).
- Delivered puts the whole list into Pantry. A shop planned for a later date keeps that date as its week.
- Delivery date and the Goals start date are separate.
- Freezer: count, "Ate" (-1, counts in today's macros, no undo toast) and "+" (+1, no macros). No reasons, no history.
- Cook time: default 30 min every day, plus a shortest and longest for weeknights and weekends (`cookMin*`). The shortest
  is waived for a slot when fewer than 6 meals fit the range. It also applies to the simple fallback meals.
- Goals steer the plan: calories follow the target up to what £65 pays for (`topUp` fills to 97% of calories, `shaveToTarget`
  trims days over by 3%, `KCAL_PULL` weights lunch and dinner picks). The cap still does not move.
  `scripts/goals-backtest.mjs` changes each setting and prints PASS, WEAK or FAIL; `scripts/shop-flow-check.mjs` covers
  eating out, lasts-until, carry and bridge days.

## Ticking meals (tested end to end)

`scripts/e2e-tick.mjs` drives the real buttons with Playwright (system Chrome, blank database keys, its own vite port):
a cooked meal, a scooped-portion meal, a home meal and the gap-day meals, each ticked then undone, checking the log row,
the day's eaten kcal on screen, Pantry, and the freezer count. It found two bugs: a ticked planned home meal left its
dishes out of the day's total (`consumed` recomputed it from rice/naan only), and gap-day meals could not be ticked
(`weekOffset > 0` meant "not started"; it is now `weekNotStarted`, by date).

## Goals tab

The "You" tab is now Goals: goal chips (incl. lean_bulk and bulk), weight,
training days, pinned calories/protein (`target_override` pref, `withOverrides` in
macroEngine.js; carbs and fat re-derive), budget, eating out. Every target in the
app comes from `calculateTargets` in App.jsx, which applies the pins. Changing any
of it rebuilds the unbought draft week via `settingsSig`.

## AI chat

Parked behind `VITE_AI_ENABLED=true`, off by default. The tab, the "Replace"
button and the ate-out estimate all disappear with it off. Nothing was deleted.

## v2 roadmap

The plan for v2 (catalogue tiers, pattern meal engine, no-AI controls, design, motion,
validation gate) lives in `docs/v2/BUILD_BRIEF.md`. It replaces the list below.

## Still on the list

- Pantry should notice ingredients going unused after eating out and roll them
  into next week rather than letting them go off
- Ninja Creami recipes if that gets bought
- Cravings currently clear after one plan — check that feels right in practice

## Working style

He can't code and doesn't want to. Explain changes in plain terms, not diffs.
He's good at catching real bugs from using the app — take those reports seriously,
they've been right every time. Don't claim something works without running it.
