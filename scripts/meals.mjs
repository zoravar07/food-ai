// npm run meals            counts, 20 random samples, audit
// npm run meals -- --steps  also prints each sample's full recipe
// SEED=7 npm run meals      repeatable samples
//
// The audit here is deliberately written separately from the rules in
// src/lib/engine: it checks the OUTPUT against plain statements of what must
// never appear, so a mistake in the rule data can't hide itself.

import { catalogue } from "../src/lib/catalogue.js";
import { generateAll, distinctKey, nutritionOf, APP_ID } from "../src/lib/engine/generate.js";
import { FLAVOURS } from "../src/lib/engine/flavours.js";
import { METHODS, EXTRA_HOB } from "../src/lib/engine/patterns.js";
import { HOB } from "../src/lib/recipes.js";
import { allIngredients } from "../src/lib/foodDatabase.js";
import { templates } from "../src/lib/mealPlanner.js";

const showSteps = process.argv.includes("--steps");
const { meals, rawCombos } = generateAll();
const ITEMS = catalogue.items;
const appIds = new Set(allIngredients.map((i) => i.id));

// ---- counts -----------------------------------------------------------------
const mains = meals.filter((m) => m.engine.flavour !== "breakfast");
const bfast = meals.filter((m) => m.engine.flavour === "breakfast");
const distinct = new Set(meals.map(distinctKey));
const distinctMains = new Set(mains.map(distinctKey));
const distinctBf = new Set(bfast.map(distinctKey));
const tally = (arr, f) => arr.reduce((a, m) => ((a[f(m)] = (a[f(m)] || 0) + 1), a), {});
const classics = Object.values(templates).flat().filter((t) => !t.eatOut);

console.log("\n=== MEAL ENGINE ===");
console.log(`Combinations tried:        ${rawCombos}  (flavour x method x protein x carb, before rules)`);
console.log(`Allowed after rules:       ${mains.length}  (${((mains.length / rawCombos) * 100).toFixed(1)}%)`);
console.log(`Distinct lunch/dinner:     ${distinctMains.size}`);
console.log(`Distinct breakfast:        ${distinctBf.size}  by the agreed definition; ${bfast.length} emitted counting the fruit variants`);
console.log(`DISTINCT MEALS (agreed):   ${distinct.size}   target 150-250`);
console.log(`Hand-written classics kept: ${classics.length} (burgers, granola bowls etc.), counted separately`);
console.log("\nBy flavour:", JSON.stringify(tally(mains, (m) => FLAVOURS[m.engine.flavour].name)));
console.log("By method: ", JSON.stringify(tally(meals, (m) => m.engine.method)));
console.log("By protein:", JSON.stringify(tally(meals, (m) => m.engine.protein)));
console.log("By carb:   ", JSON.stringify(tally(meals, (m) => m.engine.carb)));
const slotCount = { breakfast: 0, lunch: 0, dinner: 0 };
for (const m of meals) for (const s of m.slots) slotCount[s]++;
console.log("By slot:   ", JSON.stringify(slotCount));

// ---- audit ------------------------------------------------------------------
const fails = [];
const check = (cond, msg) => { if (!cond) fails.push(msg); };

// Plain statements of what must never appear together. Ingredient keys.
const ASIAN_SAUCES = ["gochujang", "teriyaki", "red_curry_paste", "green_curry_paste", "fish_sauce", "oyster_sauce", "hoisin", "mirin", "soy_sauce", "sesame_oil"];
const FRUITS = ["berries_frozen", "mango_frozen", "bananas"];
const SAVOURY_BASES = [...ASIAN_SAUCES, "tikka_paste", "harissa", "chipotle_paste", "fajita_seasoning", "pesto", "peri_peri", "tahini", "chopped_tomatoes", "coconut_milk", "garam_masala", "cumin", "mozzarella", "cheddar_light"];
const NEVER = [
  { name: "Asian sauce with sourdough, oats, brioche bun, naan or rigatoni", a: ASIAN_SAUCES, b: ["sourdough", "oats", "burger_buns", "naan", "rigatoni"] },
  { name: "fruit with any savoury base", a: FRUITS, b: SAVOURY_BASES },
  { name: "fruit with chicken, mince, burger or rice", a: FRUITS, b: ["chicken_breast", "beef_mince_5", "beef_burgers", "rice_pouch"] },
  { name: "two sauce families in one meal (tikka + harissa, gochujang + pesto...)", a: ["tikka_paste", "gochujang", "harissa", "teriyaki", "red_curry_paste", "green_curry_paste", "peri_peri", "chipotle_paste"], b: ["tikka_paste", "gochujang", "harissa", "teriyaki", "red_curry_paste", "green_curry_paste", "peri_peri", "chipotle_paste"], sameOk: true },
  { name: "brioche bun with rice, pasta, noodles or gnocchi", a: ["burger_buns"], b: ["rice_pouch", "rigatoni", "noodles", "gnocchi"] },
  { name: "oats with meat", a: ["oats"], b: ["chicken_breast", "beef_mince_5", "beef_burgers"] },
  { name: "whey in any meal", a: ["whey"], b: ["whey"], sameOk: false, anyOf: true },
];
const MAIN_CARBS = ["rice_pouch", "rigatoni", "noodles", "gnocchi", "naan", "wraps", "sourdough", "burger_buns", "sweet_potato", "wedges"];
const CORN = /corn|maize/i;

for (const m of meals) {
  const keys = m._lines.map((l) => l.key);
  const sideKeys = (m._side || []).map((l) => l.key);
  const all = [...keys, ...sideKeys];
  for (const r of NEVER) {
    if (r.anyOf) { if (all.some((k) => r.a.includes(k))) fails.push(`${m.id}: ${r.name}`); continue; }
    const A = all.filter((k) => r.a.includes(k)), B = all.filter((k) => r.b.includes(k));
    const bad = r.sameOk ? new Set(A).size > 1 : A.length && B.length;
    if (bad) fails.push(`${m.id}: ${r.name} (${[...new Set([...A, ...B])].join(", ")})`);
  }
  // one main carb
  if (m.engine.flavour !== "breakfast") {
    const carbsIn = all.filter((k) => MAIN_CARBS.includes(k));
    check(new Set(carbsIn).size === 1, `${m.id}: ${new Set(carbsIn).size} main carbs (${carbsIn.join(", ")})`);
  }
  // every ingredient resolvable
  for (const k of all) check(ITEMS[k], `${m.id}: ${k} is not in the catalogue`);
  // no corn anywhere
  for (const k of all) check(!CORN.test(k) || k === "cornflour", `${m.id}: corn (${k})`);
  // sauce keys must belong to this flavour (no cross-contamination)
  if (m.engine.flavour !== "breakfast") {
    const f = FLAVOURS[m.engine.flavour];
    const own = new Set(Object.values(f.sauce).flatMap((g) => (Array.isArray(g) ? g : Object.values(g).flat())).map((s) => s[0]));
    const base = new Set([m.engine.protein, m.engine.carb].flatMap(() => []));
    for (const k of keys) {
      const known = own.has(k) || ["olive_oil_spray"].includes(k) || MAIN_CARBS.includes(k) || ["chicken_breast", "beef_mince_5", "beef_burgers", "eggs"].includes(k) || ["broccoli_frozen", "spinach_frozen", "peas_frozen", "peppers_frozen", "onions_frozen", "edamame", "mixed_veg_frozen", "kidney_beans", "black_beans", "chickpeas"].includes(k);
      check(known, `${m.id}: ${k} is not part of the ${f.name} base`);
    }
  }
  // hob keys must exist
  for (const s of m.recipe.steps) for (const mm of s.matchAll(/\{(\w+)\}/g)) check(HOB[mm[1]] || EXTRA_HOB[mm[1]], `${m.id}: unknown hob key {${mm[1]}}`);
  for (const s of m.recipe.steps) check(!/\{\{|@/.test(s), `${m.id}: unfilled step slot in "${s.slice(0, 60)}"`);
  // size and speed
  const n = nutritionOf(m); m._n = n;
  const slot = m.slots[0];
  if (slot === "breakfast") {
    check(m.time <= 10, `${m.id}: breakfast takes ${m.time} min`);
    check(n.kcal >= 280 && n.kcal <= 800, `${m.id}: breakfast ${n.kcal} kcal`);
  } else {
    check(m.time <= 30, `${m.id}: takes ${m.time} min`);
    check(n.kcal >= 380 && n.kcal <= 1100, `${m.id}: ${n.kcal} kcal at starting portions`);
    check(n.protein >= 28, `${m.id}: only ${n.protein}g protein`);
  }
  if (m.engine.method === "blend") {
    const bottle = m._lines.reduce((s, l) => s + l.g, 0);
    check(bottle <= 400, `${m.id}: ${bottle}ml in a 400ml bottle`);
    check(!m._lines.some((l) => l.key === "protein_granola"), `${m.id}: granola blended`);
  }
}
// ids unique
check(new Set(meals.map((m) => m.id)).size === meals.length, "duplicate meal ids");
// the same food made two ways: within the fry family, one dish per flavour+protein+carb
const seen = {};
for (const m of mains) if (m.engine.group === "fry") {
  const k = `${m.engine.flavour}|${m.engine.protein}|${m.engine.carb}`;
  if (seen[k]) fails.push(`same food twice: ${seen[k]} and ${m.id}`); else seen[k] = m.id;
}
// the count itself
check(distinct.size >= 150, `only ${distinct.size} distinct meals (need 150)`);
check(distinctMains.size === mains.length, "two lunch/dinner meals share a method+flavour+protein+carb");

console.log("\n=== AUDIT ===");
if (fails.length) { console.log(`FAILED (${fails.length}):`); fails.slice(0, 40).forEach((f) => console.log("  " + f)); }
else console.log(`PASSED: ${meals.length} meals, no forbidden pair, every ingredient in the catalogue, every hob key real.`);

// ---- what's not wired --------------------------------------------------------
const need = {};
for (const m of meals) for (const k of m.engine.catalogueOnly) need[k] = (need[k] || 0) + 1;
console.log("\nCatalogue items the meals use that the app's foodDatabase.js doesn't have yet (added when wiring in):");
console.log("  " + Object.entries(need).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} (${n})`).join(", "));
console.log("Hob settings to add to HOB:", Object.keys(EXTRA_HOB).join(", "));

// ---- 20 random samples --------------------------------------------------------
const seed0 = Number(process.env.SEED) || Math.floor(Math.random() * 1e6);
let seed = seed0;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const pool = [...meals];
const sample = [];
// Stratified: 3 breakfasts, 17 lunch/dinner, so the sample isn't all one family.
const pickN = (arr, n) => { const a = [...arr]; const out = []; while (out.length < n && a.length) out.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); return out; };
sample.push(...pickN(bfast, 3), ...pickN(mains, 17));
console.log(`\n=== 20 RANDOM SAMPLES (seed ${seed0}; rerun with SEED=${seed0}) ===`);
const nm = (k) => (ITEMS[k] ? ITEMS[k].pick?.name?.replace(/^Ocado /, "") : k);
sample.forEach((m, i) => {
  const n = m._n;
  console.log(`\n${String(i + 1).padStart(2)}. ${m.name}`);
  console.log(`    ${m.slots.join("/")} · ${m.time} min · ${n.kcal} kcal · ${n.protein}g protein · ${m.engine.method} / ${FLAVOURS[m.engine.flavour]?.name || "Breakfast"}`);
  console.log("    " + [...m._lines, ...(m._side || [])].map((l) => `${l.key} ${l.qty}${ITEMS[l.key] && ["eggs", "wraps", "naan", "sourdough", "burger_buns", "beef_burgers"].includes(l.key) ? "" : "g"}`).join(", "));
  if (m.engine.vegAlt.length) console.log(`    veg swaps: ${m.engine.vegAlt.join(", ")}`);
  if (showSteps) m.recipe.steps.forEach((s, j) => console.log(`      ${j + 1}. ${s}`));
});
if (process.argv.includes("--all")) { console.log("\n=== ALL MEALS ==="); for (const m of [...meals].sort((a, b) => a.engine.flavour.localeCompare(b.engine.flavour) || a.name.localeCompare(b.name))) console.log(`${m.engine.flavour.padEnd(15)} ${m.slots.map((x) => x[0]).join("")}  ${String(m.time).padStart(2)}m ${String(m._n.kcal).padStart(4)}kcal ${String(m._n.protein).padStart(3)}g  ${m.name}`); }
console.log(showSteps ? "" : "\n(run `npm run meals -- --steps` to print full recipes)");
process.exit(fails.length ? 1 : 0);
