// generate.js — builds every meal the rules allow. No cooking knowledge lives
// here: it reads parts.js, flavours.js and patterns.js and combines them.
//
// A meal is emitted in the same shape as the hand-written templates in
// mealPlanner.js, plus an `engine` block describing how it was made.

import { catalogue } from "../catalogue.js";
import { PROTEINS, CARBS, VEG, STRETCH, FRUIT, MACRO_OVERRIDE, COOK, CARB_STEP, CARB_EARLY, CARB_STEP_TRAY } from "./parts.js";
import { FLAVOURS } from "./flavours.js";
import { METHODS, NEVER_PAIR, SERVE, SERVE_TRAY, VEG_STEP, SPINACH_NOTE, BREAKFAST_METHODS, SMOOTHIE_STEPS } from "./patterns.js";

const ITEMS = catalogue.items;

// Catalogue key -> the id the app already uses. Anything missing from this
// table is "catalogue only": the planner can't buy it until foodDatabase.js
// gets an entry, and `npm run meals` lists exactly which.
export const APP_ID = {
  chicken_breast: "chicken_breast", beef_mince_5: "beef_mince_5", beef_burgers: "qp_burger", eggs: "eggs",
  greek_yoghurt: "greek_yoghurt", milk: "milk", rice_pouch: "rice", rigatoni: "pasta", naan: "naan",
  wraps: "tortilla", sourdough: "sourdough", burger_buns: "burger_bun", sweet_potato: "sweet_potato",
  oats: "oats", spinach_frozen: "spinach", broccoli_frozen: "broccoli", peas_frozen: "peas", edamame: "edamame",
  chickpeas: "chickpeas", kidney_beans: "kidney_beans", protein_granola: "granola", berries_frozen: "berries",
  mango_frozen: "mango", bananas: "banana", teriyaki: "teriyaki_sauce", peri_peri: "peri_sauce",
  sesame_oil: "sesame_oil_g", olive_oil_spray: "olive_oil_g", peanut_butter: "peanut_butter_g",
  guacamole: "guacamole", pepperoni: "pepperoni", coconut_water: "coconut_water",
};

// Grams in one "each" item, for the calorie audit only.
const UNIT_G = { eggs: 60, wraps: 62, naan: 90, sourdough: 45, burger_buns: 60, beef_burgers: 113 };

const SAUCE_GROUP = { fry: "fry", pot: "pot", tray: "tray" };

export const idFor = (key) => APP_ID[key] || key;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Why a combination is allowed or refused. Used by generation and by the audit. */
export function compatible(flavourId, method, protein, carb) {
  const f = FLAVOURS[flavourId], m = METHODS[method];
  if (!f) return { ok: false, why: "unknown flavour" };
  if (!m) return { ok: false, why: "unknown method" };
  if (!m.protein.includes(protein)) return { ok: false, why: `${method} does not take ${protein}` };
  if (!m.carb.includes(carb)) return { ok: false, why: `${method} does not take ${carb}` };
  if (NEVER_PAIR.some(([p, c]) => p === protein && c === carb)) return { ok: false, why: `${protein} never goes with ${carb}` };
  if (!(f.allow[method] || []).includes(`${protein}.${carb}`)) return { ok: false, why: `${f.name} does not list ${method} ${protein}.${carb}` };
  return { ok: true };
}

const pick = (group, protein) => (Array.isArray(group) ? group : group[protein] || group._);

function line(key, qty, unit) {
  const g = unit === "each" ? qty * (UNIT_G[key] || 60) : qty;
  return { key, qty, g };
}

function buildMeal(flavourId, method, protein, carb) {
  const f = FLAVOURS[flavourId], m = METHODS[method];
  const P = PROTEINS[protein], C = CARBS[carb];
  const id = `${flavourId}_${method}_${protein}_${carb}`;

  const vegIds = f.veg;
  const v0 = hash(id) % vegIds.length;
  const vegOrder = vegIds.map((_, i) => vegIds[(v0 + i) % vegIds.length]);
  const vegKey = vegOrder[0];
  const V = VEG[vegKey];

  const sauce = pick(f.sauce[m.group] || f.sauce.fry, protein) || pick(f.sauce.fry, protein);
  const stretchKey = f.stretch && f.stretch[method];
  const S = stretchKey ? STRETCH[stretchKey] : null;

  const lines = [
    line(P.key, P.g, P.unit),
    line(C.key, C.g, C.unit),
    line(V.key, V.g),
    ...sauce.map(([k, g]) => line(k, g)),
  ];
  if (S) lines.push(line(S.key, S.g));
  if (m.group !== "pot") lines.push(line("olive_oil_spray", 3));

  // Steps
  const sauceNames = sauce.map((s) => s[2]);
  const expand = {
    "@carbEarly": () => (CARB_EARLY.includes(carb) ? CARB_STEP[carb] : null),
    "@carbLate": () => (CARB_EARLY.includes(carb) ? null : CARB_STEP[carb]),
    "@carbTray": () => (method === "traybake" && carb === "naan" ? null : CARB_STEP_TRAY[carb]),
    "@protein": () => (method === "traybake" && carb === "naan" ? COOK[protein].panfry : protein === "mince" && method === "panfry" && f.patty ? COOK.mince.patty : COOK[protein][method]),
    "@veg": () => (vegKey === "spinach" ? SPINACH_NOTE : VEG_STEP[pizza ? "assembly" : method]).replace("{{veg}}", V.name),
    "@sauce": () => (f.sauceStep[SAUCE_GROUP[m.group]] || f.sauceStep.fry),
    "@stretch": () => (S ? `Stir in the ${S.name}, drained, for the last 3 minutes.` : null),
    "@finish": () => (f.finishStep && f.finishStep[SAUCE_GROUP[m.group]]) || null,
    "@serve": () => (method === "traybake" && carb === "naan" ? f.pizzaStep : method === "traybake" ? SERVE_TRAY[carb] || SERVE[carb] : SERVE[carb]),
  };
  const pizza = method === "traybake" && carb === "naan";
  let tokens = pizza ? ["@protein", "@veg", "@serve"] : [...m.steps];
  // Marinades and rubs go on before the protein cooks.
  if ((f.sauceFirst || []).includes(m.group) && tokens.includes("@sauce")) {
    tokens = tokens.filter((t) => t !== "@sauce");
    tokens.splice(tokens.indexOf("@protein"), 0, "@sauce");
  }
  // Eggs in a simmer go in last, poached in the finished sauce.
  if (protein === "egg" && method === "simmer") {
    tokens = tokens.filter((t) => t !== "@protein" && t !== "@finish");
    tokens.splice(tokens.indexOf("@carbLate"), 0, "@protein", "@finish");
  }
  const steps = tokens.map((t) => expand[t]()).filter(Boolean);

  // Name
  const names = f.names || {};
  let base = names[`${method}.${protein}.${carb}`] || names[`${method}.${protein}`];
  const complete = !!base && base.endsWith("!");
  if (complete) base = base.slice(0, -1);
  let form = (m.form[carb] ?? m.form._ ?? "").trim();
  // A dish name that already says the carb (rice bowl, wrap) doesn't need it again.
  const stemWord = C.name.replace(/s$/, "").split(" ")[0].toLowerCase();
  if (complete || (base && base.toLowerCase().includes(stemWord))) form = "";
  const stem = base ? cap(base) : `${f.label} ${P.name === "beef mince" ? "beef" : P.name === "eggs" ? "egg" : P.name}${method === "simmer" ? " one-pot" : ""}`;
  const name = `${stem}${form ? " " + form : ""} & ${V.name}`.replace(/\s+/g, " ");

  const perPlan = [...new Set(lines.map((l) => l.key).filter((k) => ITEMS[k] && ITEMS[k].tier === "per_plan"))];
  const items = lines.map((l) => [idFor(l.key), l.qty]);
  const catalogueOnly = [...new Set(lines.map((l) => l.key).filter((k) => !APP_ID[k]))];

  // Sweet potato, wedges and pasta cook alongside, so the dish takes as long as the slowest part.
  const carbMin = method === "traybake" ? 0 : { sweetpot: 27, wedges: 25, pasta: 26 }[carb] || 0;

  return {
    id, name, cuisine: f.cuisine,
    items,
    proteinAnchor: idFor(P.key), carbAnchor: idFor(C.key),
    time: Math.max(m.time, carbMin),
    slots: m.slots,
    engine: { method, flavour: flavourId, protein, carb, veg: vegKey, vegAlt: vegOrder.slice(1), stretch: stretchKey || null, perPlan, catalogueOnly, group: m.group, hasFruit: false },
    recipe: { steps },
    _lines: lines,
  };
}

function fruitLine(fruitKey) {
  const F = FRUIT[fruitKey];
  return F;
}

function buildBreakfast(def, method, fruitKey) {
  const F = fruitKey ? FRUIT[fruitKey] : null;
  const vtag = fruitKey ? `_${fruitKey}` : "";
  const id = `breakfast_${method}_${def.id}${vtag}`;
  const lines = def.items.map(([k, q]) => line(k, q, ["eggs", "sourdough", "wraps"].includes(k) ? "each" : undefined));
  if (F) lines.push(line(F.key, F.g));
  const side = (def.side || []).map(([k, q]) => line(k, q));
  const fruitText = F ? { berries: "frozen strawberries", mango: "frozen mango chunks", banana: "banana, sliced thin" }[fruitKey] : "";

  let steps;
  if (method === "blend") {
    const extra = def.carb === "oats"
      ? "Add the oats and peanut butter. Oats blend finest in short bursts, or soak them in the milk overnight for a smoother drink."
      : "Add the peanut butter on top of the fruit.";
    steps = SMOOTHIE_STEPS.map((s) => s.replace("{{fruit}}", fruitText).replace("{{extra}}", extra));
    if (fruitKey === "banana") steps.splice(0, 0, "Bananas: peel, slice thin and freeze on delivery day, so they blend without stalling the motor.");
  } else {
    steps = def.steps.filter((s) => F || !s.includes("{{fruit}}")).map((s) => s.replace("{{fruit}}", fruitText));
  }
  const fruitWord = { berries: "strawberry", mango: "mango", banana: "banana" }[fruitKey];
  const name = def.name.includes("{fruit}")
    ? cap(def.name.replace("{fruit}", fruitWord))
    : `${def.name}${F ? ` with ${{ berries: "strawberries", mango: "mango", banana: "banana" }[fruitKey]}` : ""}`;
  const items = [...lines, ...side].map((l) => [idFor(l.key), l.qty]);
  return {
    id, name, cuisine: "simple", items,
    proteinAnchor: def.protein === "yoghurt" ? null : idFor(PROTEINS[def.protein].key),
    carbAnchor: def.carb === "none" ? null : idFor(({ oats: "oats", sourdough: "sourdough", granola: "protein_granola", wrap: "wraps" })[def.carb]),
    time: def.time, slots: ["breakfast"],
    engine: { method, flavour: "breakfast", protein: def.protein, carb: def.carb, veg: null, vegAlt: [], stretch: null, perPlan: [], catalogueOnly: [...new Set([...lines, ...side].map((l) => l.key).filter((k) => !APP_ID[k]))], group: method, hasFruit: !!F, variant: fruitKey || null },
    recipe: { steps },
    _lines: lines, _side: side,
  };
}

/** Everything the rules allow. Cached: it's pure. */
let _cache = null;
export function generateAll() {
  if (_cache) return _cache;
  const meals = [];
  let rawCombos = 0;
  const rejected = {};
  for (const fid of Object.keys(FLAVOURS)) {
    for (const method of Object.keys(METHODS)) {
      for (const protein of Object.keys(PROTEINS)) {
        if (PROTEINS[protein].breakfastOnly) continue;
        for (const carb of Object.keys(CARBS)) {
          if (["oats"].includes(carb)) continue;
          rawCombos++;
          const c = compatible(fid, method, protein, carb);
          if (!c.ok) { rejected[c.why.replace(/\S+\.\S+/g, "X")] = (rejected[c.why.replace(/\S+\.\S+/g, "X")] || 0) + 1; continue; }
          meals.push(buildMeal(fid, method, protein, carb));
        }
      }
    }
  }
  for (const [method, defs] of Object.entries(BREAKFAST_METHODS)) {
    for (const def of defs) {
      if (def.fruitBased) for (const fk of Object.keys(FRUIT)) meals.push(buildBreakfast(def, method, fk));
      if (!def.fruitBased || method !== "blend") meals.push(buildBreakfast(def, method, null));
    }
  }
  // Smoothies must have fruit: drop the fruitless variants.
  const out = meals.filter((m) => !(m.engine.method === "blend" && !m.engine.hasFruit));
  _cache = { meals: out, rawCombos, rejected };
  return _cache;
}

/** The distinct-meal key the brief and the user agreed: method + flavour + protein + carb. */
export const distinctKey = (m) => `${m.engine.method}|${m.engine.flavour}|${m.engine.protein}|${m.engine.carb}`;

/** Kcal and protein of a meal at its starting portions (side items included for breakfast). */
export function nutritionOf(meal) {
  let kcal = 0, protein = 0, grams = 0;
  for (const l of [...meal._lines, ...(meal._side || [])]) {
    const it = ITEMS[l.key];
    const mac = MACRO_OVERRIDE[l.key] || (it && it.macros_per_100);
    if (!mac) continue;
    kcal += (l.g * mac.kcal) / 100;
    protein += (l.g * (mac.protein ?? mac.protein_g ?? 0)) / 100;
    grams += l.g;
  }
  return { kcal: Math.round(kcal), protein: Math.round(protein), grams: Math.round(grams) };
}

/** Same shape as `templates` in mealPlanner.js: one list per slot. Not wired in yet. */
export function toTemplates() {
  const out = { breakfast: [], lunch: [], dinner: [] };
  for (const m of generateAll().meals) {
    const { _lines, _side, slots, ...rest } = m;
    for (const s of slots) out[s].push({ ...rest, slot: s });
  }
  return out;
}
