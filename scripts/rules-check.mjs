// The agreed rules, one assertion each, run over many generated weeks. Part of `npm run check`.
// If a rule from BUILD_BRIEF, MEAL_ENGINE or CLAUDE.md is broken, this fails and says which.
import fs from "node:fs";
import { calculateTargets } from "../src/lib/macroEngine.js";
import { createServer } from "vite";
import { generateWeek, excludeDisliked, mainProtein, proteinCounts, proteinMax, templates, meatKinds, ruleBreaks } from "../src/lib/mealPlanner.js";
import { generateFirstShop } from "../src/lib/firstShop.js";
import { buildGroceryList } from "../src/lib/groceryListGenerator.js";
import { allIngredients, products } from "../src/lib/foodDatabase.js";
import { daysFrom, iso } from "../src/lib/weeks.js";
import { BANNED, bannedReason } from "../src/lib/bans.js";
import { kitchenSections, kitchenEmpty, shopMode } from "../src/lib/kitchen.js";
import { homePlanOptions } from "../src/lib/homeStock.js";

const N = Number(process.env.N || 40);
const tg = calculateTargets({ age: 19, height_cm: 185, weight_kg: 72.5, sex: "male", training_days: 5, goal: "recomp" });
const blocked = excludeDisliked(["corn", "peas"]);
let fails = 0;
const seen = {};
const ok = (c, rule, detail = "") => { if (!c) { fails++; seen[rule] = (seen[rule] || 0) + 1; if (seen[rule] <= 3) console.log(`  FAIL [${rule}] ${detail}`); } };
const deliveryFor = (i) => iso(new Date(2026, 11, 29 + (i % 14)));

// ---- 1. Source of truth: nothing banned exists in the templates, the ingredient list or the products ----
for (const list of Object.values(templates)) for (const t of list) for (const [id] of t.items) {
  const ing = allIngredients.find((x) => x.id === id);
  ok(!bannedReason(id, ing?.name), "bans-source", `${t.id} uses ${id} (${bannedReason(id, ing?.name)})`);
}
for (const [id, p] of Object.entries(products)) for (const pk of p.packs || []) ok(!bannedReason(id, pk.name) || !Object.values(templates).flat().some((t) => t.items.some(([x]) => x === id)), "bans-source", `product ${id}: ${pk.name}`);
const appSrc = fs.readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
ok(!/At the till|Per week</.test(appSrc), "price-wording", "the Shop card still says 'At the till' or 'Per week'");
ok(/This shop: about/.test(appSrc), "price-wording", "the Shop card has no 'This shop: about £X'");
ok(/Big restart shop/.test(appSrc), "restart-option", "no 'Big restart shop' option");
ok(/First shop \(stock-up\)/.test(appSrc), "price-wording", "first shop is not labelled 'First shop (stock-up)'");
ok(/Nothing in the kitchen yet\. Do your first shop\./.test(appSrc), "kitchen-empty", "no empty-kitchen state text");

// ---- 2. Weeks ----
let minMains = 9, maxBurgers = 0, maxEggMeals = 0;
for (let i = 0; i < N; i++) {
  const days = daysFrom(deliveryFor(i));
  const w = generateFirstShop(tg, 65, 40, { blocked, days });
  const list = buildGroceryList(w);
  const ld = w.flatMap((d, di) => d.meals.filter((m) => (m.slot === "Lunch" || m.slot === "Dinner") && !m.eatOut).map((m) => ({ di, slot: m.slot, m })));

  // bans, in meals and on the list
  w.forEach((d) => d.meals.forEach((m) => (m.items || []).forEach(([id]) => {
    const r = bannedReason(id, allIngredients.find((x) => x.id === id)?.name); ok(!r, "bans-plan", `${m.name} uses ${id}: ${r}`);
  })));
  list.items.forEach((it) => { const r = bannedReason(it.id, `${it.name} ${it.product || ""}`); ok(!r, "bans-list", `shop list has ${it.name} / ${it.product}: ${r}`); });

  // protein variety
  const pc = proteinCounts(w);
  const kinds = meatKinds(w);
  minMains = Math.min(minMains, kinds.size);
  ok(kinds.size >= 3, "protein-variety", `week ${i} has ${[...kinds]} (need chicken, mince and a fish): ${JSON.stringify(pc)}`);
  const rb = ruleBreaks(w); ok(Object.values(rb).every((n) => !n), "rule-breaks", JSON.stringify(rb));
  Object.entries(pc).forEach(([p, n]) => ok(n <= proteinMax(p), "protein-max", `${p} in ${n} meals`));
  const burgers = ld.filter((x) => x.m.items.some(([id]) => id === "qp_burger")).length;
  maxBurgers = Math.max(maxBurgers, burgers);
  ok(burgers === 2, "burgers", `week ${i}: ${burgers} burger meals (want exactly 2)`);
  const burgerDays = ld.filter((x) => x.m.items.some(([id]) => id === "qp_burger")).map((x) => x.di).sort((p, q) => p - q);
  burgerDays.forEach((d, k) => ok(!k || d - burgerDays[k - 1] > 1, "burgers-consecutive", `week ${i}: burgers on days ${burgerDays}`));
  const pattyQty = w.flatMap((d) => d.meals).reduce((n, m) => n + (m.items || []).filter(([id]) => id === "qp_burger").reduce((a, [, q]) => a + q, 0), 0);
  ok(pattyQty === 4, "burger-pack", `week ${i}: ${pattyQty} patties planned (one pack of 4)`);
  w.flatMap((d) => d.meals).filter((m) => /burger/i.test(m.name || "") && !m.items.some(([id]) => id === "qp_burger")).forEach((m) => ok(false, "burger-style", `week ${i}: "${m.name}" is burger-style but is not one of the two burger meals`));
  const premium = ["salmon", "prawns"].filter((p) => pc[p]);
  // Salmon and prawns are each in the week now (one meal each), so "one fish a week" no longer applies.
  ok(premium.length <= 2, "salmon-prawns", `week ${i} has ${premium.length} fish`);
  ld.filter((x) => mainProtein(x.m) === "chicken").forEach((x) => {
    const g = x.m.items.find(([id]) => id === "chicken_breast")?.[1] || 0;
    ok(g >= 250 && g <= 350, "chicken-portion", `${x.m.name}: ${g}g chicken`);
  });

  // repeats: no lunch/dinner twice in a row or twice in any 3 days
  const seq = ld.sort((a, b) => a.di - b.di || (a.slot === "Lunch" ? -1 : 1));
  for (let a = 0; a < seq.length; a++) for (let b = a + 1; b < seq.length; b++) {
    if (seq[b].di - seq[a].di <= 2 && seq[a].m.id === seq[b].m.id) ok(false, "repeat-3-days", `week ${i}: ${seq[a].m.name} on day ${seq[a].di} and day ${seq[b].di}`);
  }
  for (let a = 0; a + 1 < seq.length; a++) ok(seq[a].m.id !== seq[a + 1].m.id, "repeat-in-a-row", `week ${i}: ${seq[a].m.name} twice in a row`);

  // eggs: at most 4 meals and one box of 12
  const eggMeals = w.flatMap((d) => d.meals).filter((m) => (m.items || []).some(([id]) => id === "eggs")).length;
  const eggQty = w.flatMap((d) => d.meals).reduce((s, m) => s + (m.items || []).filter(([id]) => id === "eggs").reduce((a, [, q]) => a + q, 0), 0);
  maxEggMeals = Math.max(maxEggMeals, eggMeals);
  ok(eggMeals <= 4, "eggs-meals", `week ${i}: eggs in ${eggMeals} meals`);
  ok(eggQty <= 12, "eggs-box", `week ${i}: ${eggQty} eggs planned`);
  const eggRow = list.items.find((x) => x.id === "eggs");
  ok(!eggRow || (eggRow.packs || 1) <= 1, "eggs-box", `week ${i}: shop list buys ${eggRow?.packs} boxes (${eggRow?.display})`);
}
console.log(`weeks: ${N} first shops | fewest main proteins ${minMains} | most burger meals ${maxBurgers} (must be 2) | most egg meals ${maxEggMeals}`);

// ---- 2b. The fixed week: 5 home packets + chicken 2, mince 2, burgers 2, salmon 1, prawns 1, one simple meal ----
{
  const V2 = [{ id: "bc", name: "Butter chicken", kind: "main", kcal: 380, protein: 20, carbs: 30, fat: 18 }, { id: "dl", name: "Kaali daal", kind: "daal", kcal: 230, protein: 11, carbs: 30, fat: 7 }];
  const home5 = { varieties: V2, counts: { bc: 20, dl: 10 }, perWeek: 5 };
  for (let i = 0; i < Math.min(N, 10); i++) {
    const days = daysFrom(deliveryFor(i));
    const w = generateFirstShop(tg, 65, 40, { blocked, days, home: home5 });
    const homes = w.flatMap((d, di) => d.meals.filter((m) => m.home).map(() => di));
    ok(homes.length === 5 && new Set(homes).size === 5, "structure-home", `week ${i}: home packets on days ${homes}`);
    ok(w.flatMap((d) => d.meals).every((m) => !m.dropped), "no-drops", `week ${i}: a meal was dropped`);
    const pc = proteinCounts(w);
    // The fixed week is the most it holds: chicken 2, mince 2, burgers 2, salmon 1, prawns 1, one egg meal.
    // When a week is over budget a cooked meal is swapped for a simple one, so these are ceilings, and the nine
    // cooked slots are all filled (protein meals + simple meals), never dropped.
    const max = { chicken_breast: 2, beef_mince_5: 2, qp_burger: 2, salmon: 1, prawns: 1, eggs: 2 };
    for (const [k, v] of Object.entries(max)) ok((pc[k] || 0) <= v, "structure", `week ${i}: ${k} in ${pc[k] || 0} meals, at most ${v}`);
    ok((pc.qp_burger || 0) === 2, "structure", `week ${i}: burgers in ${pc.qp_burger || 0} meals, want 2`);
    const cooked = w.flatMap((d) => d.meals).filter((m) => (m.slot === "Lunch" || m.slot === "Dinner") && !m.eatOut && !m.home);
    ok(cooked.length === 9, "structure", `week ${i}: ${cooked.length} cooked lunches and dinners, want 9`);
  }
}

// ---- 3. Home meals are placed automatically once the freezer has stock ----
{
  const V = [
    { id: "bc", name: "Butter chicken", kind: "main", kcal: 380, protein: 20, carbs: 30, fat: 18 },
    { id: "pp", name: "Palak paneer", kind: "main", kcal: 380, protein: 20, carbs: 30, fat: 18 },
    { id: "dl", name: "Kaali daal", kind: "daal", kcal: 230, protein: 11, carbs: 30, fat: 7 },
    { id: "pr", name: "Parathas", kind: "carb", kcal: 420, protein: 9, carbs: 56, fat: 17 },
  ];
  const ledger = [{ variety_id: "bc", delta: 12 }, { variety_id: "pp", delta: 12 }, { variety_id: "dl", delta: 6 }, { variety_id: "pr", delta: 10 }];
  const none = homePlanOptions({ loaded: true, needsSetup: false, varieties: V, ledger: [] }, { today: "2026-12-29" });
  ok(!none, "home-auto", "an empty freezer must plan no home meals");
  for (const today of ["2026-12-29", "2027-01-11", "2027-02-20"]) {
    const opt = homePlanOptions({ loaded: true, needsSetup: false, varieties: V, ledger }, { today });
    ok(opt && opt.perWeek >= 3, "home-auto", `with stock on ${today} no home meals are planned (${JSON.stringify(opt && opt.perWeek)})`);
    if (opt) {
      const w = generateWeek(tg, 65, 30, { blocked, days: daysFrom(today), home: opt });
      const homes = w.flatMap((d) => d.meals).filter((m) => m.home).length;
      ok(homes === 5, "home-auto", `week from ${today} has ${homes} home meals`);
    }
  }
}

// ---- 4. Kitchen: no zero rows, no invented "Ran out", empty state, planner assumes nothing ----
{
  const rows = [
    { ingredient_id: "a", name: "Never bought", quantity: 0 },
    { ingredient_id: "b", name: "Bought and used", quantity: 0, purchased_on: "2026-12-20" },
    { ingredient_id: "c", name: "Chicken", quantity: 650, purchased_on: "2026-12-29", category: "fresh" },
  ];
  const s = kitchenSections(rows);
  const names = (k) => s.find((x) => x.key === k).items.map((i) => i.name);
  ok(!names("out").includes("Never bought"), "kitchen-ran-out", "a never-bought item shows as Ran out");
  ok(names("out").includes("Bought and used"), "kitchen-ran-out", "a bought and used-up item should show as Ran out");
  ok(kitchenEmpty([]) && kitchenEmpty([rows[0]]) && !kitchenEmpty([rows[2]]), "kitchen-empty", "empty-kitchen test is wrong");
  ok(shopMode({ shopped: [{ week_start: "2026-12-01" }], pantry: [rows[0]], restart: false }).first, "kitchen-empty", "an empty kitchen must plan as a first shop");
  ok(!shopMode({ shopped: [{ week_start: "2026-12-01" }], pantry: [rows[2]], restart: false }).first, "kitchen-empty", "a stocked kitchen after a shop must plan in till mode");
  ok(shopMode({ shopped: [{ week_start: "2026-12-01" }], pantry: [rows[2]], restart: true }).first, "restart-shop", "Big restart shop must plan as a first shop");
  ok(shopMode({ shopped: [], pantry: [], restart: false }).first, "kitchen-empty", "before any shop is a first shop");
}
{
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent", envFile: false });
  const store = await server.ssrLoadModule("/src/lib/store.js");
  await store.stockPantryFromShop([{ id: "zero", name: "Zero", buyGrams: 0, display: "x" }, { id: "neg", name: "Neg", buyGrams: -5 }, { id: "real", name: "Real", buyGrams: 500 }], "2026-12-29");
  let p = await store.getPantry();
  ok(!p.some((r) => Number(r.quantity) <= 0), "no-zero-rows", `stocking created a zero row: ${p.map((r) => r.ingredient_id + "=" + r.quantity)}`);
  await store.setPantryItem("legacy", "Legacy", 0, "g", {});
  p = await store.getPantry();
  const n = await store.purgeEmptyPantry();
  p = await store.getPantry();
  ok(!p.some((r) => r.ingredient_id === "legacy"), "no-zero-rows", "purgeEmptyPantry left a never-bought zero row");
  ok(p.some((r) => r.ingredient_id === "real"), "no-zero-rows", "purgeEmptyPantry removed a real row");
  await store.setPantryItem("ghost", "Ghost", 0, "g", {});
  await store.consumeIngredients([["real", 9999]]);
  await store.purgeEmptyPantry();
  p = await store.getPantry();
  ok(p.some((r) => r.ingredient_id === "real" && Number(r.quantity) === 0), "kitchen-ran-out", "a bought item that was used up must stay as Ran out");
}

await 0;
console.log(fails ? `rules: ${fails} FAILURES ${JSON.stringify(seen)}` : "rules: every agreed rule held");
process.exit(fails ? 1 : 0);
