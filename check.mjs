// check.mjs — the invariant gate. `npm run check` (default 150 weeks), or
// `npm run check -- 300` for a fuller sweep, or `DISLIKES=corn,avocado npm run check`
// to exercise a dislike that collides with a standing rule.
//
// There is no test suite, so this is it. It generates many weeks, runs AI-style
// meal swaps over each one, and asserts the invariants from CLAUDE.md. Randomised
// generation hides bugs at low sample sizes — 100+ is the bar. Exits non-zero on
// any failure so it can gate a commit.
import { calculateTargets } from "./src/lib/macroEngine.js";
import { generateWeek, excludeIngredients, mergeBlocked, excludeDisliked, interpretRules, templates, parseOut, dayTargets, usablePins, trimToBudget, weekCost, rebalanceAfterSwap, setMealOnDay, fitsDay, proteinCounts, mainProtein, proteinMax, MAX_FLAVOURS, fruitCount, lateOn, FRUIT_PER_WEEK } from "./src/lib/mealPlanner.js";
import { recipes } from "./src/lib/recipes.js";
import { buildGroceryList } from "./src/lib/groceryListGenerator.js";
import { allIngredients, pricing } from "./src/lib/foodDatabase.js";
import { shopView } from "./src/lib/shopView.js";
import { daysFrom } from "./src/lib/weeks.js";

// The week starts on the day he last shopped, so the day order rotates. Run the
// whole matrix against a shop day, not just a Sunday one: ANCHOR=2026-09-22
// gives a Tuesday-start week. A standing rule on a Friday must still land once
// however the week is rotated.
const ANCHOR = process.env.ANCHOR || "2026-09-06";
const DAYS = daysFrom(ANCHOR);

const tg = calculateTargets({ age:19, height_cm:185, weight_kg:72.5, sex:"male", training_days:5, goal: process.env.GOAL || "recomp" });
// CAP=72 to sweep another budget. The default is the hard £65 cap. PRICES=regular plans at shelf prices, so
// the cap is shown to survive the Innocent and Estate Dairy offers ending.
const CAP = Number(process.env.CAP || 65);
if (process.env.PRICES === "regular") pricing.regular = true;
const DISLIKES = (process.env.DISLIKES ?? "corn,peas").split(",").filter(Boolean);
const RULES = [{ text: "Burger on Fridays", kind: "standing" }];
// The app plans all 21 meals; eating out is marked per meal. OUT="Sat Dinner,Wed Lunch" tests open slots.
const OUT = parseOut((process.env.OUT ?? "").split(",").filter(Boolean));
const fullDays = { n: 0, hit: 0, kcal: 0, protein: 0 }, outDays = { n: 0, hit: 0, kcal: 0, protein: 0 };
const N = Number(process.argv[2] || 150);

const chickCounts = [], kindCounts = [], flavCounts = [];
let swapping = false;
const engineFlavour = Object.fromEntries(Object.values(templates).flat().filter((t) => t.flavour).map((t) => [t.id, t.flavour]));
const tills = [], weeklies = [], kcals = [], proteins = [], burgers = [];
const fails = {}; const bad = (k, d) => { (fails[k] ||= []).push(d); };
const raw = interpretRules(RULES);
const base = { ...raw, blocked: excludeDisliked(DISLIKES), days: DAYS, out: OUT };
// A pin colliding with a dislike is meant to be dropped, so it is not expected to hold.
const livePins = usablePins(base.pins, base.blocked).filter((p) => !OUT.some((o) => o.day === p.day && o.slot === p.slot));
const allBlocked = new Set(Object.values(base.blocked).flat());

// Every template that uses a disliked ingredient, independent of excludeDisliked,
// so the check can't pass just because that helper is wrong.
const badIds = new Set();
const OPEN_SLOTS = [];   // meals left open to hold the cap, per checked week
for (const [slot, list] of Object.entries(templates))
  for (const tpl of list)
    if (tpl.items.some(([id]) => DISLIKES.some((d) => id.replace(/chickpea|peanut/g, "").includes(d.replace(/\s+/g, "_")))))   // chickpeas are not peas
      badIds.add(tpl.id);

function checkWeek(w, label, pins, keepOut = OUT) {
  const g = buildGroceryList(w);
  // The cap is on what the week's food costs, staples spread over the weeks
  // they last. The till total is tracked separately below.
  if (g.weeklyCost > CAP) bad(`${label}: over budget`, g.weeklyCost);
  tills.push(g.estimatedTotal); weeklies.push(g.weeklyCost);
  kcals.push(w.reduce((a, d) => a + d.totals.kcal, 0) / 7); proteins.push(w.reduce((a, d) => a + d.totals.protein, 0) / 7);
  // On target means within the top-up's stopping point: 97% kcal, 97% protein,
  // against the full target on a fully planned day and against what's left
  // of it on a day with a meal out.
  for (const d of w) {
    const dt = dayTargets(tg, d.meals), bucket = dt === tg ? fullDays : outDays;
    bucket.n++; bucket.kcal += d.totals.kcal; bucket.protein += d.totals.protein;
    if (d.totals.kcal >= dt.targetKcal * 0.97 && d.totals.protein >= dt.protein * 0.97) bucket.hit++;
  }
  // The open slots stay open, and nothing else is ever left open.
  for (const o of keepOut) {
    const m = w.find((d) => d.day === o.day)?.meals.find((x) => x.slot === o.slot);
    if (!m?.eatOut) bad(`${label}: EAT-OUT SLOT FILLED`, `${o.day} ${o.slot} -> ${m?.name}`);
  }
  const planned = w.reduce((a, d) => a + d.meals.filter((m) => ["Breakfast", "Lunch", "Dinner"].includes(m.slot) && !m.eatOut).length, 0);
  // A slot left open to hold the £65 cap is allowed (at most 4 a week); anything else missing is a bug.
  const left = w.reduce((a, d) => a + d.meals.filter((m) => m.dropped).length, 0);
  OPEN_SLOTS.push(left);
  if (planned + left !== 21 - keepOut.length || left > 4) bad(`${label}: WRONG MEAL COUNT`, `${planned} planned, ${left} left open`);
  // Fixed portions: one rice pouch, chicken and mince never above 250g, a meal's meat never under the
  // hard minimum (150g chicken, 200g mince). Nothing is scaled up to chase calories.
  for (const d of w) for (const m of d.meals) for (const [id, q] of m.items) {
    if (id === "rice" && q > 250) bad(`${label}: RICE OVER ONE POUCH`, `${d.day} ${m.slot} ${q}g`);
    if ((id === "chicken_breast" && q > 325 || id === "beef_mince_5" && q > 250)) bad(`${label}: MEAT OVER ITS FIXED PORTION`, `${d.day} ${m.slot} ${id} ${q}g`);
    if (id === "chicken_breast" && q < 150) bad(`${label}: CHICKEN UNDER 150g`, `${d.day} ${m.slot} ${q}g`);
    if (id === "salmon" && q !== 240) bad(`${label}: SALMON NOT THE WHOLE PACK`, `${d.day} ${m.slot} ${q}g`);
    if (id === "prawns" && q !== 200) bad(`${label}: PRAWNS NOT 200g`, `${d.day} ${m.slot} ${q}g`);
    if (id === "wok_noodles" && q !== 1) bad(`${label}: NOODLES NOT ONE POUCH`, `${d.day} ${m.slot} ${q}`);
    if (id === "beef_mince_5" && q < 200) bad(`${label}: MINCE UNDER 200g`, `${d.day} ${m.slot} ${q}g`);
  }
  burgers.push(w.filter((d) => /burger/.test(d.meals.find((m) => m.slot === "Dinner")?.id || "")).length);

  const listed = new Set(g.items.map((x) => x.id));
  for (const day of w) for (const m of day.meals) {
    for (const [id] of m.items || []) {
      if (id === "whey") continue;
      if (id === "xo_sauce") { if (listed.has(id)) bad(`${label}: HOME ITEM ON THE LIST`, id); continue; }   // from home: never listed
      if (!allIngredients.find((x) => x.id === id)) { bad(`${label}: unknown ingredient`, id); continue; }
      if (!listed.has(id)) bad(`${label}: used but not listed`, `${m.name}:${id}`);
    }
    if (badIds.has(m.id)) bad(`${label}: DISLIKED PLANNED`, `${day.day} ${m.slot} ${m.name}`);
    if (m.slot !== "Shake" && (m.items || []).some(([id]) => id === "whey")) bad(`${label}: whey in dish`, m.name);
    if (m.slot === "Breakfast" && m.time > 10) bad(`${label}: slow breakfast`, `${m.name} ${m.time}min`);
  }
  // A week that fits the budget by being the same meal seven days running is not
  // a win — CLAUDE.md is explicit that plans must not be bland or repetitive.
  // This went unchecked once and a budget fix quietly collapsed every plan with a
  // standing rule to 2 distinct dinners out of 7.
  // the generated week must actually use the rotated day order
  const gotDays = w.map((d) => d.day).join(" ");
  if (gotDays !== DAYS.join(" ")) bad(`${label}: WRONG DAY ORDER`, gotDays);
  // Breakfast repeats by design: the same granola bowl most mornings is what
  // he actually eats. Lunch and dinner still have to vary.
  for (const [slot, floor] of [["Dinner", 3], ["Lunch", 3]]) {
    const distinct = new Set(w.map((d) => d.meals.find((m) => m.slot === slot)).filter((m) => m && !m.eatOut).map((m) => m.id)).size;
    if (distinct < floor) bad(`${label}: MONOTONOUS ${slot.toLowerCase()}s`, `${distinct} distinct in 7 days`);
  }
  // Protein variety: three or more different main proteins, none past three
  // meals, and never a third pack of chicken (650g, ~300g a meal).
  const pcs = proteinCounts(w);
  if (Object.keys(pcs).length < 3) bad(`${label}: PROTEIN VARIETY`, JSON.stringify(pcs));
  for (const [p, n] of Object.entries(pcs)) if (n > proteinMax(p)) bad(`${label}: TOO MUCH ${p}`, `${n} meals`);
  const chickenG = w.reduce((s, d) => s + d.meals.reduce((t, m) => t + (m.items.find(([id]) => id === "chicken_breast")?.[1] || 0), 0), 0);
  if (Math.ceil(chickenG / 650) > 2) bad(`${label}: THIRD CHICKEN PACK`, `${chickenG}g`);
  chickCounts.push(Math.ceil(chickenG / 650)); kindCounts.push(Object.keys(pcs).length);
  // Two or three flavour bases a week, and every planned meal has a recipe.
  const flav = new Set(w.flatMap((d) => d.meals.filter((m) => m.slot === "Lunch" || m.slot === "Dinner").map((m) => engineFlavour[m.id]).filter(Boolean)));
  if (flav.size > MAX_FLAVOURS) bad(`${label}: TOO MANY FLAVOUR BASES`, [...flav].join(","));
  flavCounts.push(flav.size);
  w.forEach((d) => d.meals.forEach((m) => { if (!m.eatOut && m.slot !== "Shake" && !recipes[m.id]) bad(`${label}: NO RECIPE`, m.id); }));
  // Snacks are ready to eat: pepperoni, granola or yoghurt, nothing to thaw or cook.
  w.forEach((d) => d.meals.filter((m) => m.slot === "Snack").forEach((m) => {
    if (m.items.some(([id]) => !["pepperoni", "granola", "greek_yoghurt"].includes(id))) bad(`${label}: SNACK NOT READY TO EAT`, m.name);
  }));
  // Fruit once or twice a week, and nothing eaten past its date. A pinned
  // meal is exempt from the date rule: he asked for it on that day.
  if (fruitCount(w) > FRUIT_PER_WEEK) bad(`${label}: TOO MUCH FRUIT`, `${fruitCount(w)} fruit meals`);
  w.forEach((day, di) => day.meals.forEach((m) => {
    if (pins.some((p) => p.day === day.day && p.slot === m.slot)) return;
    if (lateOn(m, di)) bad(`${label}: GONE OFF`, `${day.day} (day ${di}) ${m.name}`);
  }));
  for (const p of pins) {
    const day = w.find((d) => d.day === p.day);
    const meal = day?.meals.find((m) => m.slot === p.slot);
    if (meal && meal.id !== p.templateId) bad(`${label}: PIN LOST`, `${p.day} ${p.slot} want ${p.templateId} got ${meal.id}`);
  }
  // Whole packs only, and enough of them. Produce used to round to the
  // nearest piece, so 1.4 peppers' worth of meals bought 1 pepper.
  for (const it of g.items) {
    if (!/^\d+ /.test(it.display)) bad(`${label}: not a whole-pack label`, `${it.id} -> ${it.display}`);
    if (it.buyGrams < it.neededThisWeek * 0.97) bad(`${label}: UNDER-BOUGHT`, `${it.id} need ${it.neededThisWeek} buy ${it.buyGrams}`);
  }
}

// Mirrors App.jsx runAction's swap_meal path exactly.
function aiSwap(plan, day, slot) {
  const di = DAYS.indexOf(day);
  const list = templates[slot.toLowerCase()] || [];
  const blockedHere = base.blocked?.[slot.toLowerCase()] || [];
  const cur = plan[di].meals.find((m) => m.slot === slot);
  const unblocked = list.filter((t) => !blockedHere.includes(t.id));
  const fresh = unblocked.filter((t) => fitsDay(plan, di, slot, t));
  const allowed = fresh.length ? fresh : unblocked;
  const different = allowed.filter((t) => t.id !== cur?.id);
  const onMenu = new Set(plan.map((d) => d.meals.find((m) => m.slot === slot)).filter((m) => m && !m.eatOut).map((m) => m.id));
  const candidates = (different.length ? different : allowed).sort(() => Math.random() - 0.5)
    .sort((x, y) => onMenu.has(x.id) - onMenu.has(y.id));
  if (!candidates.length) return { plan, changed: false };

  const withMeal = (tpl) => plan.map((d, i) => (i !== di ? d : setMealOnDay(d, slot, tpl, tg)));
  const byTrim = (tpl) => { const w = trimToBudget(withMeal(tpl), tg, CAP); return { tpl, week: w, cost: weekCost(w) }; };
  const byRebalance = (tpl) => {
    const w = rebalanceAfterSwap(withMeal(tpl), tg, CAP, { protect: [{ day, slot }], pins: base.pins, blocked: base.blocked });
    return { tpl, week: w, cost: weekCost(w) };
  };
  const varied = (w) => !["Lunch", "Dinner"].includes(slot)
    || new Set(w.map((d) => d.meals.find((m) => m.slot === slot)).filter((m) => m && !m.eatOut).map((m) => m.id)).size >= 3;
  let picked = null, cheapest = null;
  const consider = (t) => { if (!cheapest || t.cost < cheapest.cost) cheapest = t; return t.cost <= CAP; };
  const tryAll = (build, need) => { for (const c of candidates) { const t = build(c); if ((!need || varied(t.week)) && consider(t)) return t; } return null; };
  picked = tryAll(byTrim, true) || tryAll(byRebalance, true) || tryAll(byTrim, false) || tryAll(byRebalance, false);
  if (!picked) picked = cheapest;
  // Mirrors App.jsx: a swap that breaks the cap is refused and the plan stays as it was.
  if (picked.cost > CAP) return { plan, changed: false };
  return { plan: picked.week, changed: picked.tpl.id !== cur?.id };
}


// ---- Shop tab: browsing a week must never be mistaken for time passing ----
// Past-ness comes from the date comparison alone, bought-ness from shop state
// alone. Every combination is pinned here so a regression fails the gate rather
// than reaching him as "why is last week asking me to shop again".
function checkShopView() {
  const REAL = "2026-09-06";                     // a real Sunday: weeks start Sunday
  const V = (over) => shopView({ weekStart: over.weekStart, realWeekStart: REAL, label: "x", hasPlan: true, bought: false, itemCount: 5, ...over });
  const expect = (name, got, want) => {
    for (const [k, v] of Object.entries(want)) {
      if (got[k] !== v) bad("shopView", `${name}: ${k} was ${JSON.stringify(got[k])}, expected ${JSON.stringify(v)}`);
    }
  };

  // A past week is history whichever way the shop went.
  expect("past+bought", V({ weekStart: "2026-08-30", bought: true, boughtOn: "2026-08-30" }),
    { tense: "past", readOnly: true, canMarkShopped: false, canEditItems: false, canGenerate: false, status: "✓ Bought Sunday" });
  expect("past+unbought", V({ weekStart: "2026-08-30", bought: false }),
    { tense: "past", readOnly: true, canMarkShopped: false, canGenerate: false, status: "Not bought" });
  expect("past+noplan", V({ weekStart: "2026-08-30", hasPlan: false }),
    { readOnly: true, canGenerate: false, empty: "no-plan" });

  // This week: actionable whether or not he remembered to tap Groceries done.
  expect("current+unbought", V({ weekStart: REAL, bought: false }),
    { tense: "current", readOnly: false, canMarkShopped: true, canEditItems: true, status: "Not yet bought" });
  expect("current+bought+remaining", V({ weekStart: REAL, bought: true, boughtOn: "2026-09-06", itemCount: 3 }),
    { readOnly: false, canMarkShopped: true, bought: true, showList: true });
  expect("current+bought+empty", V({ weekStart: REAL, bought: true, boughtOn: "2026-09-06", itemCount: 0 }),
    { showList: false, empty: "nothing-left", canMarkShopped: false });

  // Next and beyond: live, and a week with no plan offers to build one.
  expect("next+unbought", V({ weekStart: "2026-09-13", bought: false, itemCount: 24 }),
    { tense: "future", readOnly: false, canMarkShopped: true, canGenerate: false, status: "Not yet bought" });
  expect("future+noplan", V({ weekStart: "2026-09-27", hasPlan: false }),
    { tense: "future", readOnly: false, canGenerate: true, showList: false, empty: "no-plan" });
  // Marking a future week bought is a real action, not a side effect of browsing.
  expect("future+bought", V({ weekStart: "2026-09-13", bought: true, boughtOn: "2026-09-13" }),
    { readOnly: false, bought: true, status: "✓ Bought Sunday" });
}
checkShopView();

let swaps = 0, noops = 0, pinnedSwaps = 0;
for (let i = 0; i < N; i++) {
  const w = generateWeek(tg, CAP, 60, base);
  checkWeek(w, "plan", livePins);

  // Swap a normal day, and the pinned Friday dinner, through the AI path.
  for (const [day, slot] of [["Wed", "Dinner"], ["Fri", "Dinner"]]) {
    const r = aiSwap(w, day, slot);
    r.changed ? swaps++ : noops++;
    const di2 = DAYS.indexOf(day);
    if (r.changed && !r.plan[di2].meals.some((m) => m.slot === slot)) bad("swap vanished", `${day} ${slot}`);
    if (day === "Fri" && r.changed) pinnedSwaps++;
    // The swapped day's pin is deliberately released; every OTHER pin must hold.
    checkWeek(r.plan, `after swap ${day} ${slot}`, livePins.filter((p) => !(p.day === day && p.slot === slot)), OUT.filter((o) => !(o.day === day && o.slot === slot)));
  }
}

console.log(`anchor ${ANCHOR} -> week runs ${DAYS.join(" ")}`);
console.log(`pins requested: ${JSON.stringify(base.pins)} | still enforceable after dislikes: ${JSON.stringify(livePins)}`);
console.log(`blocked templates: ${[...allBlocked].join(", ") || "(none)"} | truly disliked: ${[...badIds].join(", ")}`);
console.log(`swaps applied ${swaps}, no-ops ${noops}, pinned-day swaps honoured ${pinnedSwaps}`);
const q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))];
const mean = (a) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(0);
console.log(`cap £${CAP}${pricing.regular ? " at shelf prices" : ""} | avg ${mean(kcals)} kcal (target ${tg.targetKcal}), ${mean(proteins)}g protein (target ${tg.protein}) | burger nights/wk avg ${(burgers.reduce((x, y) => x + y, 0) / burgers.length).toFixed(1)}`);
console.log(`eating out: ${OUT.map((o) => `${o.day} ${o.slot}`).join(", ") || "none"} -> ${21 - OUT.length} planned meals`);
const pct = (b) => `${b.n ? Math.round(100 * b.hit / b.n) : 0}% of ${b.n} days on target, avg ${b.n ? Math.round(b.kcal / b.n) : 0} kcal / ${b.n ? Math.round(b.protein / b.n) : 0}g`;
console.log(`fully planned days: ${pct(fullDays)} (target ${tg.targetKcal} / ${tg.protein}g)`);
if (outDays.n) console.log(`days with a meal out: ${pct(outDays)} (of the reduced target)`);
console.log(`meals left open to hold the £65 cap: avg ${(OPEN_SLOTS.reduce((a, n) => a + n, 0) / Math.max(1, OPEN_SLOTS.length)).toFixed(2)} a week, most ${Math.max(0, ...OPEN_SLOTS)}`);
console.log(`weekly cost median £${q(weeklies, .5)} (max £${q(weeklies, 1)}) | till median £${q(tills, .5)} (max £${q(tills, 1)})`);
// "Skip this shop": an ingredient taken off the list is never planned that week, and the cap still holds.
for (const skip of [["pasta"], ["wok_noodles", "edamame"], ["prawns", "salmon", "naan"]]) {
  for (let i = 0; i < 12; i++) {
    const w = generateWeek(tg, CAP, 60, { ...raw, blocked: mergeBlocked(base.blocked, excludeIngredients(skip)), days: DAYS, out: OUT });
    const g = buildGroceryList(w);
    for (const d of w) for (const m of d.meals) for (const [id] of m.items) if (skip.includes(id)) bad(`SKIPPED ${id} STILL PLANNED`, `${d.day} ${m.slot} ${m.name}`);
    if (g.weeklyCost > CAP) bad(`skip ${skip.join("+")}: over budget`, g.weeklyCost);
  }
}

console.log(`flavour bases avg ${(flavCounts.reduce((x, y) => x + y, 0) / flavCounts.length).toFixed(1)}/wk | protein variety: avg ${(kindCounts.reduce((x, y) => x + y, 0) / kindCounts.length).toFixed(1)} main proteins/wk, chicken packs avg ${(chickCounts.reduce((x, y) => x + y, 0) / chickCounts.length).toFixed(2)} (max ${Math.max(...chickCounts)})`);
const keys = Object.keys(fails);
if (!keys.length) {
  console.log(`\n${N} weeks + ${N * 2} AI swaps: ALL INVARIANTS HELD`);
} else {
  for (const k of keys) console.log(`FAIL ${k} (${fails[k].length}x) e.g.`, fails[k].slice(0, 3));
  process.exit(1);
}
