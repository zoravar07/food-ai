# zofood v2 — build brief

Read this whole file before writing code. It replaces the old roadmap in CLAUDE.md; update CLAUDE.md to point here once v2 is underway.

Files that come with this brief (all in `docs/v2/`):

| File | What it is |
|---|---|
| `ingredient_catalogue.json` | 78 Ocado products I picked, sorted into four tiers, with price, pack, alternatives, macro and shelf-life estimates |
| `zofood_ocado_scan.json` | Raw scan: 108 Ocado searches, 580 products, logged in, 27 Dec 2026 |
| `build_catalogue.py` | Rebuilds the catalogue from the scan. Edit picks here, not in the JSON |
| `sample_week.py` | Prices and macro-checks a 17-meal week from the catalogue. Becomes the seed of the new validation gate |

Work in branches, one per section below, and merge each to `main` only after `npm run check` passes. Show me plans before building anything in sections 4, 5 and 7.

---

## 1. Housekeeping first

1. `feat/shop-today` has commit `5d8a088` that never reached `main` or `origin`. Merge and push it before anything else.
2. Rename hungryvar → zofood everywhere: folder `~/Desktop/Projects/zofood`, `package.json`, `index.html`, `manifest.json` (name + short_name), service worker cache keys, `CLAUDE.md`, `SETUP.md`, `supabase_schema.sql` comments, `src/App.jsx`, `src/lib/assistant.js`, `.vercel/repo.json`. Grep case-insensitively afterwards and show me what's left.
3. Give me exact steps for the parts I do myself: renaming the GitHub repo (and fixing the remote), renaming the Vercel project so the URL becomes `zofood.vercel.app`.
4. Changing service worker cache keys must not strand my phone on a dead bundle. Make the new SW claim clients and purge old caches on activate.

## 2. Skills

37 skills are downloaded to `~/Desktop/Projects/zo-skills/`. Install the ones this build needs into `~/.claude/skills/` as symlinks. Show me each SKILL.md's frontmatter before installing it.

For this build use: `better-design`, `make-interfaces-feel-better`, `frontend-design-deslop`, `motion-director`, `web-motion-auditor`, `spotkit`, `logo-design`, `extract-design-system`, plus the already-installed `impeccable-design-rules`, `motion-framer` and `design-taste-frontend`.

Skip for now: the cc-skills writing/ops skills (press releases, LinkedIn, PromQL…), Remocn and remotion-video-agent (video), ppt-agent-skill (Chinese-language slides).

If two design skills disagree, this brief wins, then `impeccable-design-rules`.

## 3. Ingredient data

Replace the invented parts of `foodDatabase.js` with `ingredient_catalogue.json`.

**The four tiers decide when something is bought:**

| Tier | Rule | Examples |
|---|---|---|
| `cupboard` | Always assumed in stock. Bought only when it runs out. Cost counts as the fraction used | pasta, soy, teriyaki, sesame oil, spices, tins, oats, peanut butter |
| `freezer` | Assumed in stock, restocked when low. Cost = fraction used | frozen onions, spinach, broccoli, peppers, berries, mango, sweet potato, 5% mince (frozen 750g) |
| `weekly` | Perishable core, bought most weeks in whole packs | chicken, eggs, milk, yoghurt 1kg, granola, bananas, rice pouches, sourdough, buns, burgers, coconut water |
| `per_plan` | Bought **only** in a week where a planned meal uses it | red curry paste pot, coconut milk, harissa, gochujang, chipotle, tikka pot, pesto, naan, wraps, noodles, gnocchi, mozzarella, guacamole |

This is the "be smart" rule: Thai week buys a curry paste pot and a tin of coconut milk; a wrap week buys harissa and wraps; nothing per-plan sits in the cupboard for a month.

**Things to do with the data:**

- **Verify macros.** Every `macros_per_100` value is an estimate. Check each against its Ocado product page and correct it. Same for `shelf_days`. Flag any you can't confirm.
- **Alternatives.** If a pick is out of stock or meaningfully more expensive than an alternative that week, the shop list offers the alternative. Keep this simple: a fallback list, not live re-pricing.
- **Price drift.** Prices already moved between November and the scan (chicken £4.90 → £4.95, mince £5.05 → £5.20). Store `price_checked_at` per item and show a quiet "prices from 27 Dec" note rather than pretending prices are live.
- **Bananas for smoothies are fresh, frozen at home.** Ocado's frozen banana is £9.67/kg; five fresh bananas are 78p. Recipe step: peel, slice, freeze on delivery day.

Notable finds from the scan, already reflected in the picks: M&S microwave basmati 70p vs Tilda £1; M&S brioche buns £1.50 vs Warburtons £2.85; East End spices ~5x cheaper per gram than Schwartz (but East End's paprika isn't smoked); frozen 5% mince cheaper per kg than fresh; Pip & Nut 1kg on offer at half the per-kg price of the 300g; single-use 50g curry paste pots and 165ml coconut milk tins exist.

## 4. Meal engine v2 — patterns, not a list

The library is currently 13 hand-written meals. Don't write thousands of recipes. Build a pattern system that generates meals from parts, and keeps growing as the catalogue grows.

**Dimensions:**
- **Method** — pan-fry, stir-fry, one-pot/simmer, traybake/oven, assembly (bowls, sandwiches, wraps, toast), blend (smoothies)
- **Flavour base** — Korean, Thai, Mexican, Indian, Italian, Japanese, Chinese, Middle Eastern, American (burgers), plain/breakfast
- **Protein** — chicken breast, 5% mince, burgers, eggs, Greek yoghurt; chickpeas/beans as a protein-ish base
- **Carb** — rice pouch, rigatoni/penne, noodles, gnocchi, naan, wraps, sourdough, buns, sweet potato, wedges, oats
- **Veg** — the frozen range

**Compatibility is the real work.** A naive generator will happily produce gochujang on sourdough with strawberries. Every flavour base declares which methods, proteins and carbs it accepts; every pattern declares its slots. A combination exists only if every pair is compatible. Write these rules as data, not if-statements, so I can read and edit them.

**Recipe text comes from the pattern, not per meal.** The hob settings already work this way (`HOB.mince` is used by every recipe that browns mince). Extend it: a pattern has step templates with technique keys and ingredient slots, so a stir-fry with chicken + teriyaki and one with mince + gochujang share their steps.

**Target:** 150–250 genuinely distinct meals after compatibility filtering. Show me the count, and 20 random samples, before wiring it into the planner. If the samples contain anything I wouldn't eat, the compatibility rules are wrong.

**Planner rules:**

1. **17 planned meals a week by default** — 5 breakfasts, 6 lunches, 6 dinners — with breakfasts as skippable slots (I skip some when I wake up late). Configurable in Settings.
2. **Use whole packs.** This is the most important rule here. In the first version of `sample_week.py` the plan bought 12 eggs and used 3, 300g granola and used 120g, 1.3kg chicken and used 950g, which came to 1,946 kcal/day. Using every perishable pack fully, same £40.88 at the till, gave 2,476 kcal/day. The planner should treat leftover perishables as food already paid for and plan them in, including as snacks (eggs, toast, granola topping).
3. **Shelf-life sequencing.** Plan perishables inside their window: sourdough within ~5 days, opened coconut milk within 3 days (so curry nights go back to back), pesto within ~5 days, guacamole within 2. Chicken for meals after day 3 gets a "freeze on delivery" note.
4. **Flavour bases per week.** Pick 2–3 bases a week so per-plan items stay few and get used up. Rotate across weeks for variety. No base twice in a row unless I pin it.
5. **Budget: £60–65 cap, prefer the lower end.** Show two numbers on the Shop tab: what I pay at the till this week, and the true weekly cost including the used share of cupboard/freezer. The sample week: £40.88 at the till, £57.75 true cost.
6. **Targets.** Recomp: 2,554 kcal, 170g protein (a fixed target since Dec 2026; the goal setting is Recomp). Whey is kept out of food: count 1.5 scoops a day toward protein, gym day or not, but never put it in a recipe and never on the shop list. The sample week landed at 156g protein from food, so whey closes the gap.
7. **Eating out.** 1–2 meals a week are eaten out and not planned. Don't push the planned days to compensate.

**Smoothies.** I have a portable electric blender bottle (USB-charged, blades in the base). Smoothie breakfasts: milk, Greek yoghurt (1kg tub now), frozen fruit, banana, oats, peanut butter, honey. Rotate the fruit week to week — berries, mango, banana-heavy.

Write the smoothie recipes for that kind of blender, not a full-size one:
- **Capacity.** Assume ~400ml blended total. The sample week's smoothie (300ml milk + 150g yoghurt + 200g fruit + 50g oats + PB) is too much for one bottle — split it or scale it down.
- **Liquid first**, then yoghurt, then fruit on top, so the blades catch.
- **Frozen fruit:** small pieces, or 5–10 minutes out of the freezer first. Fully frozen chunks stall small motors. Bananas get sliced thin before freezing for this reason.
- **Oats:** blend fine in short bursts, or soak in the milk overnight for a smoother result.
- **Granola doesn't go in.** It's a topping or eaten on the side.
- **Calories:** a smaller smoothie means fewer breakfast calories. Make up the difference on the side (granola, PB toast) rather than overfilling the bottle — and keep the whole-pack rule.
- Short pulses, shake between them; note "rinse straight after" as the last step.

## 5. No-AI controls

The planner is already deterministic code. The AI only handles free-text edits. Build buttons for everything I currently have to ask the AI for, all local, instant and free:

- **Swap this meal** — a sheet of alternatives for the same slot, ranked by: fits remaining budget, uses what's open/in stock, similar macros, not disliked, not eaten in the last 2 weeks
- **Remove an ingredient / add an ingredient** to a meal, with macros and the shop list updating live
- **Pick this week's cuisines** — chips for flavour bases; the plan regenerates around them
- **Use up what's open** — prioritises opened per-plan items and perishables near their date
- **Skip breakfast today / eating out** — one tap, frees the slot without reshuffling the rest
- **Not feeling it** — re-rolls one meal within the same cuisine

The AI stays as an optional extra for free text ("something spicy with what I've got"). If it's out of quota, nothing else is affected.

## 6. Design

Light theme, navy/purple undertone, premium. Premium here means restraint: lots of space, few colours, real hierarchy, and motion that feels physical. No gradients, glassmorphism or glow.

**Tokens (porcelain and ink):**

```
--bg            #F6F5FA   page, faint lavender
--surface       #FFFFFF   cards, sheets
--text          #14152B   ink navy
--text-2        #4A4D66
--text-3        #6B6E86   meta text (passes AA on --bg)
--hairline      #E4E3EE
--accent        #4B3FA8   deep indigo-violet (8:1 on white)
--accent-press  #3F348F
--accent-soft   #E9E6F8   chips, selected tab pill
--accent-ink    #3A2F8F   text on --accent-soft
--success #2E7D5B / soft #E3F2EA
--warning #B5651D / soft #FBEFE3
--danger  #C2413B / soft #FBE7E5
--shadow-1  0 1px 2px rgba(20,21,43,.04), 0 6px 20px rgba(20,21,43,.06)
--radius-card 18px   --radius-control 14px   --radius-chip 999px
```

Put every colour through tokens so the two other palettes I looked at (lilac mist, navy slate) can be swapped in by editing one file.

**Type:** system stack (`-apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, sans-serif`) — on my iPhone that's SF, which is the most "native premium" option available. Tabular numbers (`font-variant-numeric: tabular-nums`) for every price, kcal and gram figure, so counters don't jitter. Two weights only.

**Logo:** redo the app icon in the new palette. Keep the idea of a lowercase z with a bowl worked into it, but the previous attempts didn't land — use the `logo-design` skill, show me 4–6 options as images before regenerating icons.

**Layout:** fix the outstanding safe-area problem (bottom pushed down, pages not fitting) as part of this. Test on a real iPhone viewport, not a stubbed inset.

## 7. Motion

Use `motion` (Framer Motion). Springs, not fixed-duration tweens, for anything I touch — so animations are interruptible by default. Animate only `transform` and `opacity`. Hold 60fps on an iPhone.

| Interaction | Where in zofood | Spec |
|---|---|---|
| Button press | every button, meal card, chip | scale to 0.97 on press, spring back (stiffness 500, damping 30). No colour flash |
| Tab indicator | bottom tab bar, cuisine chips, week segments | one `layoutId` pill that slides between tabs, spring (400 / 35) |
| Number counter | kcal, protein, £ totals, item counts | values roll to the new number over ~400ms with tabular digits; never jump |
| Expanding cards | meal card → recipe view | shared-element transition (`layoutId`): the card grows into the recipe screen and shrinks back. No page swap |
| Icon morphing | checkbox → tick, + → ×, play/pause in cook mode | SVG path morph or stroke-draw, ~250ms |
| Expanding buttons | "I'm shopping today" button → confirm sheet; swap button → alternatives sheet | button morphs into the sheet, not a modal popping in |
| Slide direction | week navigation, tab changes | direction-aware: next week slides in from the right, previous from the left. Same for tabs by index |
| Animated sorting | shop list | ticked items sink to a "got it" section with a layout animation, not a jump |
| Drag and drop | Plan tab | long-press a meal (≈350ms) to lift it, drag onto another day to swap. Lifted card scales 1.03 with a deeper shadow; others make room |
| Interruptible animations | everywhere | tapping mid-animation reverses from the current position. Test by spamming taps |
| Animated undo | removing a meal, ticking/unticking, "groceries done" | the item collapses (height + opacity); a toast with a draining progress ring; Undo plays the collapse in reverse |
| Magnetic buttons, cursor spotlight | desktop only | gate behind `@media (hover: hover) and (pointer: fine)`. Off on touch |

**Reduced motion:** with `prefers-reduced-motion`, replace movement with short cross-fades. Counters update instantly.

**Haptics:** iOS PWAs can't trigger haptics from the web. Don't fake it; the press-scale does that job.

Run `web-motion-auditor` over the result and fix what it finds.

## 8. Validation gate

Extend `npm run check` so these fail loudly rather than reaching me:

- 500+ generated weeks: no week over £65 true cost; till total reported
- Calories within 95–105% of target on planned days; protein within 90% before whey
- **Whole-pack usage:** every perishable pack bought is ≥90% used, or the leftover is scheduled for the next week
- No incompatible combination ever generated (sample and assert)
- No shelf-life violation (perishable used after its window)
- No disliked ingredient; no meal repeated within 14 days
- Per-plan items only appear in weeks that use them
- Distinct meal count ≥150

## 9. Order of work

1. Housekeeping (section 1) — merge, rename, ship
2. Skills install (section 2)
3. Catalogue in, macros verified (section 3)
4. Pattern engine + compatibility rules — show me counts and samples (section 4)
5. Planner rules + validation gate (sections 4, 8)
6. No-AI controls (section 5)
7. Design tokens, layout fix, logo (section 6)
8. Motion pass (section 7)

Ship to `main` after each step that passes the gate. Tell me what to test on my phone after each deploy.

## Open questions for me

- Goal: confirm Recomp (2,554 kcal / 170g) is what's set.
- Stay on Estate Dairy 10% yoghurt, or move to Odysea 2% for ~40g more protein a week? (Default: stay.)
- First shop needs a one-off stock-up: about £63 for every cupboard item and £33 for the freezer. Spread it over 2–3 shops — tell me if you'd rather the app sequence that automatically.
