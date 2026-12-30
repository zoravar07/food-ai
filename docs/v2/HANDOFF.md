# Handoff: where zofood stands (written 30 Dec 2026)

Written after the session was cut off mid protein audit. Anyone picking this up should read this first, then `BUILD_BRIEF.md`, `SHOP_CYCLE.md` and `MEAL_ENGINE.md`.

The owner (Zoravar) does not code and does not want to. Explain changes in plain terms. Never print, echo or log secret values (for example `ZOFOOD_KEY`). Commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Push with `git -c credential.helper= -c credential.helper='!gh auth git-credential' push ...`. Confirm before anything destructive or outward-facing. A "stop" from the owner halts work at once.

Full conversation transcript, for anything this file lacks:
`/Users/zoravarsingh/.claude/projects/-Users-zoravarsingh-Desktop-Projects-zopro-ai/c2ab79f2-4da6-4a12-997b-e754ec9c1819.jsonl`

How to read the quotes below: text in "quotation marks" is the owner's own wording, copied from the messages I still had verbatim. Where I only had a summary of a message, I say so. Where a line is my reading of the code, I say so.

## 1. Branches (repo `~/Desktop/Projects/hungryvar_Main`, remote `https://github.com/zoravar07/hungryvar.git`, live at https://hungryvar.vercel.app)

| Branch | Commit | State |
|---|---|---|
| `main` | `d249605` | Live on Vercel. Contains the shop cycle (delivery date, Delivered, In the kitchen, logging eats stock, next shop ≤ £65), first-shop till cap £90, home-meal protein top-up, tinted tab bar. |
| `fix/rules-audit` | `02f0275` | One commit ahead of `main`. NOT merged, NOT pushed. Kitchen fixes, planner rule audit, one shop price, `scripts/rules-check.mjs`. Its `gate-check` protein gate fails (see section 4). |
| `feat/flexible-week` | `02f0275` | Created from `fix/rules-audit`, same commit. NOT pushed. **All flexible-week work is uncommitted in the working tree** (listed below). If the working tree is lost, that work is lost. |
| Everything else | various | Old feature branches from earlier phases (`feat/shop-cycle`, `feat/gate`, `feat/till`, `feat/home-planner`, and so on). Their work is already in `main` or superseded. Do not build on them. |

Uncommitted on `feat/flexible-week` (the flexible-week work):
- New: `src/lib/quantities.js`, `src/lib/weekOps.js`, `src/lib/flexApp.js`, `src/components/FlexWeek.jsx`, `scripts/flex-check.mjs`.
- Edited: `src/App.jsx` (Change button and sheets, portion picker, pre-shop check, Ran out / Still have some, snacks section, frozen tag), `src/lib/foodDatabase.js` (blueberries, carrots, hummus), `src/lib/groceryListGenerator.js`, `src/lib/mealPlanner.js` (blueberry breakfast, edamame and carrot snacks), `src/lib/recipes.js`, `package.json` (`flex-check` added to `npm run check`).

Other repos:
- `zopro-ai` (`~/Desktop/Projects/zopro-ai`, remote `https://github.com/zoravar07/main-ai.git`): zofood food data in Zopro, pushed as `3959000` on `main`.
- `zopro-web` (`~/Desktop/Projects/zopro-web`, private repo `zoravar07/zopro-web`). Netlify site `5cc5b0a0-a1ed-4825-8964-5d3736948073`. `ZOFOOD_KEY` is NOT set on Netlify. The owner said they will add it on the website themselves. Skip it.

Supabase project `lxgbnwdrlqknvgaekfis` is the only project. Do not add database columns. Older-schema fallbacks exist, so new per-item data goes in localStorage (`hv-frozen`, `hv-full`) and plan-ahead marks go on the plan day objects (`day.blocks`).

Last check results: `till-check`, `rules-check`, `flex-check`, `shop-cycle-check`, `goals-check` and `zopro-check` all pass when run one by one. `npm run check` stops at `gate-check` (protein: 352 of 500 weeks under 90%, average 153 g, 88%).

Screens: the meal action sheet and the re-flow warning were built and screenshotted at 390x844. The owner has not yet said they are good. Do not merge until they do.

## 2. Decisions

### 2a. Weekly structure (the owner's latest wording)
"weekly structure (14 slots, 5 home packets + 9 cooked: chicken 2, mince 2, burgers 2, salmon 1, prawns 1, 1 simple meal)"

That is 14 lunch and dinner slots: 5 home packets and 9 cooked meals. This was listed in the message that asked for this file, so I have it only in that form. The earlier original message is in the transcript.

**Open conflict to settle with the owner:** the rules-audit encoded "burgers at most 1" (`rules-check` reports "most burger meals 1"), but the structure above says burgers 2. Either the structure means two burger meals a week, or it means one pack served twice. Ask before touching it.

### 2b. Rules from the rules audit (from my summary of the owner's message, not word for word)
- Burgers: at most 1 per week as implemented today (see the conflict above).
- Eggs: at most 4 egg meals a week, at most 12 eggs, one box.
- No meal repeats within 3 days.
- At least 3 kinds of meat across the week.
- Home meals (freezer packets) are placed automatically.
- Chicken about 300 g a meal.
- Flavour base: capped per week (the planner enforces a flavour-base cap, at most 3 a week in the current code).
- Bread: pre-sliced sourdough. Brioche is banned.
- Pasta and rice: basmati is replaced by the Tilda jasmine pouch. Tinned chickpeas are banned.
- No bottled citrus: lemon juice is replaced by lime (fresh).
- Price wording on the shop: "This shop: about £X". First shop reads "First shop (stock-up)". A kitchen with nothing in it gets "Big restart shop".
- Bottom sheets stay at or under 85% of screen height.
- Kitchen: no zero-quantity rows (22 were deleted from the owner's Supabase `pantry` table with their approval). "Ran out" shows only for bought-and-used rows. "Have it" stocks the kitchen. There is an empty-kitchen state.

### 2c. Breakfasts (the owner's words)
"Breakfasts: rotate granola + milk, eggs on sourdough, yoghurt + blueberries (add blueberries, fresh or frozen, whichever is cheaper)."
Later wording in the handoff request: "yoghurt + any one fruit a week". Blueberries are the first fruit. Only frozen blueberries are priced (£3.10 for 350 g, Ocado scan). There is no fresh price, so "whichever is cheaper" cannot be compared yet.

### 2d. Snacks (the owner's words)
"Snacks: an optional small snack list on the shop: fresh edamame, carrots + hummus, granola/cereal, pepperoni. Protein bars and biscuits come from home, so never put them on the list."
Carrot and hummus prices in the code are my estimates (carrots £0.10 per 100 g, hummus £0.50 per 100 g).

### 2e. Whey and protein
- "Whey: after gym days, already owned, not on the list." (flexible-week request.) The app has no gym-days setting. The plan today has a Shake slot every day. Ask the owner whether to limit it to gym days.
- Latest instruction: "Whey: 1.5 scoops per shake instead of a second shake. Still owned stock, not on the shop list."
- "Target is now 170 g a day (update Goals and the gate)."
- "Count protein from everything, including milk, yoghurt, granola, bread, cheese and rice/noodles. Check every catalogue item has real protein values and none are 0 by mistake."
- "If a day is still a little short, the planner can nudge portions: one extra egg in an egg meal, or up to ~50 g extra chicken/mince in a meat meal, as long as it stays within the pack (whole-pack rule) and under £65."
- "Run the gate again at 170 g and show me the average and worst day, with 5 home packets and with an empty freezer."

None of these protein changes are in the code yet. Today's code still uses 2.4 g/kg (174 g), a one-scoop shake, and a second-scoop top-up only on home-packet days (`topUpHomeProtein` in `src/lib/mealPlanner.js`).

### 2f. Budget
- First shop (stock-up) till at most £90. Later shops till at most £65 (`steady` mode, leftovers netted off). Weekly cost cap £65.
- Earlier A/B/C question about the protein gate (second whey scoop, a £70 cap, a second burger or fifth egg meal) is now answered by 2e: 1.5 scoops plus small portion nudges, cap stays £65.

### 2g. Flexible week and quantity tracking (the owner's words, shortened)
- "Model: a week is a set of meals backed by what's bought. The days are only a suggested order."
- On any meal, one tap plus undo: move to another day or slot, swap with another planned meal, eaten out (ingredients go back to the kitchen), home packet instead (takes one from the freezer, ingredients go back), skip (not hungry), something simple instead (egg fried rice, eggs on toast, pasta with what's left), replace with any meal the kitchen can make.
- After every change, re-flow the week so perishables are eaten before their use-by. If a change pushes something past its use-by, warn and offer: move it earlier, or freeze it (if freezable). "Never just refuse. Always offer the closest option that works and say why."
- Plan ahead: mark a day or slot as dinner out, event or late. The plan works around it (a home packet or something simple on late days). Leave a Google Calendar hook, do not build it.
- Unused food carries over and the next shop buys less because of it.
- Quantities: every kitchen item stores its amount from the pack size at Delivered. Countable items (eggs, patties, pouches, slices, fillets) are exact. Scooped items (yoghurt, granola, milk, cereal) are estimates. Every meal has set portions per ingredient. Scooped items show small / normal / big when logging (0.6x / 1x / 1.5x). Planned meals reserve their ingredients. Free amount = in kitchen minus reserved. "Replace with" offers only meals the free amount covers. If a choice would use another planned meal's share, say which meal and offer a swap for that one. Cupboard tier (sauces, oils, spices, condiments) is have it / ran out only. Any item gets "Ran out" and "Still have some". Before each shop, a quick check for scooped items only: none / a bit / half / most. It resets the estimates and the list uses the corrected amounts.
- Simulation requirement: random move, swap, eat out, home packet, skip, simple-instead, small and big portions, snacks from reserved items, and the pre-shop check, over 8 weeks. Invariants: nothing negative, nothing past its use-by, budget held, undo exact. This is `scripts/flex-check.mjs`.
- "Show me the meal action sheet and the re-flow warning on a 390x844 screen before merging." Done, awaiting the owner's reaction.

### 2h. Settings and the Zopro summary API
The owner listed "settings list" and "Zopro summary API (today, spend, trends)" in the request for this file, but I do not have their original wording. What exists: a Settings screen with Goal, Account and the "Changes" control; and `zopro-ai`/`zopro-web` consume a food summary (today, 7-day and 30-day views, protein headline) through the `ZOFOOD_KEY`-protected endpoint, tested by `scripts/zopro-check.mjs`. Treat both as "needs the owner to restate". Look in the transcript before changing either.

## 3. How the engine works (so the next person does not re-derive it)
- Plan: 7 days, each `{day, meals:[{slot, id, name, items:[[ingredientId, grams|count]], kcal, protein}], totals}`. Slots: Breakfast, Lunch, Snack, Shake, Dinner, Dessert. Eat-out meals are `{eatOut:true, items:[]}`. Home meals are `{eatOut:true, home:true, packets, kcal, protein}`.
- `src/lib/mealPlanner.js`: `generateWeek`, rules, `topUpHomeProtein`. `groceryListGenerator.js`: `buildGroceryList` (whole packs, `buyGrams`, `estCost`, `weeklyCost`). `store.js`: pantry rows in grams, `consumeIngredients` / `restoreIngredients` on eaten logs.
- Flexible week: pure functions on a plain JSON state. Undo restores the previous state. Every operation returns `{state, warnings, note}`. Warnings carry options and never refuse.

## 4. What is left to do, in order

1. **Finish the protein audit** (I was part-way through; no code changed yet). Findings so far, from a script over all 104 catalogue ingredients:
   - Protein 0 or missing: `olive_oil_g`, `sesame_oil_g` (fine at 0), `coconut_milk` and `light_mayo` (real values are small but not 0; set them, about 1 g per 100 g each, after checking the pack label in `docs/v2/ingredient_catalogue.json`).
   - To verify: whether rice (3.6), pasta (5), rice noodles (1.8) and wok noodles (4.5) are per 100 g cooked while the planner counts raw grams. Raw pasta is about 12 g per 100 g and raw rice about 7. If the basis is wrong, protein is undercounted. Fix the basis, not the planner.
   - Looked fine: eggs 13, sourdough 9.7, oats 11, granola 21, milk 3.6, Greek yoghurt 9.8, cheese 25, burger bun 11, naan 8.3, tortilla 9.1, edamame 12, hummus 8.
   - Still to confirm that every counted item reaches the day total (`analyseDay` in `macroEngine.js` counts all items; check the planner's own totals match it).
2. **Set the target to 170 g**: `src/lib/macroEngine.js` (fixed 170, not 2.4 g/kg), `scripts/goals-check.mjs` (currently asserts 174 in two places), `scripts/zopro-check.mjs` (fixture 174), the Goals screen text, and `docs/v2/BUILD_BRIEF.md` (lines mentioning 174 g and "1 scoop/day").
3. **Whey 1.5 scoops per shake**: change the Shake template in `mealPlanner.js` (`items: [["whey", 1]]`) to 1.5 and retire the second-scoop `topUpHomeProtein`. Whey stays owned stock and off the list. Check the "1.5 scoops" label in `foodDatabase.js` (`displayQty`).
4. **Portion nudges**: when a day is still a little short, add one egg in an egg meal, or up to about 50 g chicken or mince in a meat meal, only if it stays inside the pack already being bought and the week stays under £65.
5. **Run the gate at 170 g** and report average and worst day twice: with 5 home packets and with an empty freezer. Update `scripts/gate-check.mjs` (the 90% rule becomes 90% of 170 g, and add a worst-day figure).
6. Settle the burger conflict in 2a, and the whey gym-days question in 2e.
7. Run `npm run check` all the way through.
8. Commit the flexible-week work on `feat/flexible-week` and get the owner's reaction to the two 390x844 screens.
9. Only after steps 7 and 8: merge `fix/rules-audit`, then `feat/flexible-week`, into `main`, push with the credential-helper command above, confirm Vercel deployed, and tell the owner to re-add the app to the home screen.
10. Still open from earlier: the owner adds `ZOFOOD_KEY` on Netlify; the grey-band layout symptom never reproduced; the planner stores home meals with 0 kcal and 0 protein inside generated weeks (latent quirk); Google Calendar is an empty hook (`blocksFromCalendar` in `weekOps.js`).
