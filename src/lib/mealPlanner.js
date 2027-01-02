// mealPlanner.js
// Builds a 7-day plan from meal templates, scaled to hit the day's macro targets,
// avoiding repeats, capping single expensive ingredients, and — new — enforcing
// an actual weekly budget ceiling by swapping out the priciest meals until the
// whole week's grocery cost fits.

import { allIngredients, estimateItemCost, weekCostOf, tooLate, products, isStaple } from "./foodDatabase.js";
import { buildGroceryList, weeklyCostOf } from "./groceryListGenerator.js";
import { DAY_NAMES } from "./weeks.js";
import { toTemplates } from "./engine/generate.js";
import { packetMacros, paceWeek, composeHomeMeals, HOME_PER_WEEK } from "./homeStock.js";

const allDb = allIngredients;
const dbById = new Map(allDb.map((x) => [x.id, x]));
const lookup = (id) => dbById.get(id);

const WEEKLY_CAP = { salmon: 1, steak: 1, prawns: 1 };
/** One whey shake a day, 1.5 scoops, gym day or not. Owned stock: never on the shop list, never costed. */
export const WHEY_SCOOPS = 1.5;

// Sanity ceilings: no single meal should ever exceed these, regardless of how
// short the day is on calories. Prevents absurd outputs like a 770-kcal bowl of oats.
// Lunch was 900 and stopped a second rice pouch on 1 day in 7 at £68; that's
// a training day's lunch, not an excessive one.
const SLOT_KCAL_CEILING = { Breakfast: 750, Lunch: 1150, Dinner: 1100, Snack: 300 };
// Hard caps on how much of any one ingredient can land in a single meal.
// Fixed portions, never scaled to chase calories: one rice pouch (250g) a meal,
// chicken ~300g (1.5-2 breasts; a 650g pack is two meals), mince 250g (half a 500g pack).
// The calorie gap is made up from breakfast, snacks, sides, oil, PB and yoghurt.
const INGREDIENT_MIN_G = { chicken_breast: 300, beef_mince_5: 250, salmon: 240, prawns: 200, qp_burger: 2 };
// Last resort only (a swap the user asked for that cannot otherwise fit the cap).
const HARD_MIN_G = { chicken_breast: 200, beef_mince_5: 200, salmon: 240, prawns: 200, qp_burger: 2 };
const INGREDIENT_MAX_G = {
  eggs: 3,   // 3 eggs a meal x 4 egg meals = one box of 12, never two
  chicken_breast: 300, beef_mince_5: 250, salmon: 240, prawns: 200, wok_noodles: 1, teriyaki_sachet: 1, hoisin_sachet: 1, mirin_sachet: 1,
  // Rice is up to two pouches and pasta 200g dry: one pouch was the binding
  // limit on lunch in a third of planned days.
  oats: 90, rice: 250, pasta: 200, potato: 400, sweet_potato: 350, rice_noodles: 150,
  // Granola at 50g keeps it to a box a week, which is what he gets through.
  sourdough: 4, pita: 130, tortilla: 3, breadcrumbs: 60, greek_yoghurt: 300,
  naan: 2, burger_bun: 2, qp_burger: 2, granola: 42, milk: 300,
  peanut_butter_g: 30,
  berries: 200, blueberries: 150, banana: 150, mango: 200, cheese: 60, avocado: 100,
};

// The library is built from what his Ocado orders show he actually buys, plus
// frozen veg and tins that keep: no fresh produce, nothing that rots. Most
// meals are assembly or a single pan; anything 25 minutes or over has to earn
// it. `max` is how many times a week a meal may appear: breakfast is the same
// granola bowl most days because that's what he eats, and burger night is
// several nights a week, not one. Fruit is a once- or twice-a-week thing for
// him, so anything with fruit in it counts against FRUIT_PER_WEEK. Sourdough
// is the cheap, no-cook filler: toast and sandwiches, never cooking.
export const templates = {
  breakfast: [
    { id: "granola_bowl", name: "Protein granola & yoghurt", cuisine: "simple", items: [["greek_yoghurt", 130], ["granola", 42], ["milk", 150]], proteinAnchor: null, carbAnchor: "granola", time: 2, max: 7 },
    { id: "granola_berry_bowl", name: "Protein granola, yoghurt & strawberries", cuisine: "simple", items: [["greek_yoghurt", 130], ["granola", 42], ["berries", 80], ["milk", 100]], proteinAnchor: null, carbAnchor: "granola", time: 2 },
    // The third breakfast in the rotation: granola and milk, eggs on sourdough, yoghurt and blueberries.
    { id: "yoghurt_blueberries", name: "Greek yoghurt & blueberries", cuisine: "simple", items: [["greek_yoghurt", 200], ["blueberries", 100], ["granola", 20]], proteinAnchor: null, carbAnchor: "granola", time: 2, max: 3 },
    { id: "mango_granola_bowl", name: "Protein granola, yoghurt & mango", cuisine: "simple", items: [["greek_yoghurt", 130], ["granola", 42], ["mango", 80], ["milk", 100]], proteinAnchor: null, carbAnchor: "granola", time: 2 },
    { id: "eggs_sourdough", name: "Scrambled eggs & spinach on sourdough", cuisine: "simple", items: [["eggs", 3], ["sourdough", 2], ["spinach", 100], ["milk", 30]], proteinAnchor: "eggs", carbAnchor: "sourdough", time: 8, max: 3 },
    { id: "pb_toast_breakfast", name: "Peanut butter sourdough & yoghurt", cuisine: "simple", items: [["sourdough", 2], ["peanut_butter_g", 20], ["greek_yoghurt", 150]], proteinAnchor: null, carbAnchor: "sourdough", time: 4, max: 3 },
    { id: "berry_smoothie", name: "Strawberry & peanut butter smoothie", cuisine: "simple", items: [["milk", 300], ["greek_yoghurt", 100], ["berries", 100], ["peanut_butter_g", 20], ["honey", 8]], proteinAnchor: null, carbAnchor: null, time: 3 },
  ],
  lunch: [
    { id: "veg_egg_fried_rice", name: "Egg-fried rice with broccoli & edamame", cuisine: "chinese", items: [["eggs", 3], ["rice", 250], ["broccoli", 100], ["edamame", 40], ["soy_sauce", 15], ["sesame_oil_g", 5]], proteinAnchor: "eggs", carbAnchor: "rice", time: 12 },
    { id: "teriyaki_chicken_bowl", name: "Teriyaki chicken, edamame & rice bowl", cuisine: "japanese", items: [["chicken_breast", 300], ["rice", 250], ["teriyaki_sachet", 1], ["edamame", 60], ["broccoli", 80]], proteinAnchor: "chicken_breast", carbAnchor: "rice", time: 15 },
    { id: "peri_rice_bowl", name: "Peri-peri chicken, rice & broccoli", cuisine: "simple", items: [["chicken_breast", 300], ["rice", 250], ["broccoli", 100], ["peri_sauce", 25], ["peri_rub", 4]], proteinAnchor: "chicken_breast", carbAnchor: "rice", time: 15 },
    { id: "soy_sesame_bowl", name: "Soy-sesame chicken, edamame & rice bowl", cuisine: "japanese", items: [["chicken_breast", 300], ["rice", 250], ["edamame", 80], ["broccoli", 80], ["soy_sauce", 20], ["sesame_oil_g", 5]], proteinAnchor: "chicken_breast", carbAnchor: "rice", time: 15 },
    { id: "egg_fried_rice", name: "Chicken & broccoli egg-fried rice", cuisine: "chinese", items: [["chicken_breast", 300], ["eggs", 2], ["rice", 250], ["broccoli", 100], ["edamame", 40], ["spinach", 50], ["olive_oil_g", 5]], proteinAnchor: "chicken_breast", carbAnchor: "rice", time: 15 },
    { id: "chilli_rice_lunch", name: "Quick beef chilli rice", cuisine: "mexican", items: [["beef_mince_5", 250], ["pasta_sauce", 150], ["spinach", 80], ["rice", 250], ["peri_rub", 4]], proteinAnchor: "beef_mince_5", carbAnchor: "rice", time: 18 },
    { id: "peri_chicken_sandwich", name: "Peri-peri chicken sourdough sandwich", cuisine: "simple", items: [["chicken_breast", 300], ["sourdough", 2], ["spinach", 40], ["peri_sauce", 15], ["peri_rub", 3]], proteinAnchor: "chicken_breast", carbAnchor: "sourdough", time: 12 },
    { id: "egg_guac_toast", name: "Peri-peri eggs on sourdough", cuisine: "mediterranean", items: [["eggs", 3], ["sourdough", 2], ["spinach", 50], ["peri_sauce", 10]], proteinAnchor: "eggs", carbAnchor: "sourdough", time: 8 },
    { id: "chicken_noodle_lunch", name: "Soy chicken & edamame wok noodles", cuisine: "chinese", items: [["chicken_breast", 300], ["wok_noodles", 1], ["edamame", 60], ["broccoli", 80], ["soy_sauce", 20], ["sesame_oil_g", 5]], proteinAnchor: "chicken_breast", carbAnchor: "wok_noodles", time: 12 },
    { id: "prawn_noodle_lunch", name: "Prawn & broccoli wok noodles", cuisine: "chinese", items: [["prawns", 200], ["wok_noodles", 1], ["broccoli", 100], ["soy_sauce", 15], ["sesame_oil_g", 5]], proteinAnchor: "prawns", carbAnchor: "wok_noodles", time: 12 },
  ],
  snack: [
    // The only snack. A small handful a day rather than half a pack, so a 130g pack lasts most of a week.
    { id: "pepperoni_snack", name: "Pepperoni slices", items: [["pepperoni", 18]], proteinAnchor: null, carbAnchor: null, time: 1, max: 7 },
    // Straight from the cupboard or fridge, nothing to thaw or cook. Swap pool only (`optional`): a second box of granola or tub of yoghurt costs more than the snack is worth.
    // Optional snacks, picked from the Shop tab: fresh edamame, carrots and hummus, granola or cereal, pepperoni.
    { id: "edamame_snack", name: "Fresh edamame", items: [["edamame", 80]], proteinAnchor: null, carbAnchor: null, time: 1, max: 2, optional: true },
    { id: "carrot_hummus_snack", name: "Carrots & hummus", items: [["carrots", 100], ["hummus", 50]], proteinAnchor: null, carbAnchor: null, time: 2, max: 2, optional: true },
    { id: "granola_snack", name: "Protein granola handful", items: [["granola", 30]], proteinAnchor: null, carbAnchor: null, time: 1, max: 3, optional: true },
    { id: "yoghurt_snack", name: "Greek yoghurt pot", items: [["greek_yoghurt", 150]], proteinAnchor: null, carbAnchor: null, time: 1, max: 3, optional: true },
  ],
  dessert: [
    { id: "strawberry_dessert", name: "Warm strawberries", items: [["berries", 120]], proteinAnchor: null, carbAnchor: null, time: 2 },
    { id: "mango_dessert", name: "Mango chunks", items: [["mango", 120]], proteinAnchor: null, carbAnchor: null, time: 1 },
    { id: "mango_strawberry_dessert", name: "Mango & strawberries", items: [["mango", 60], ["berries", 60]], proteinAnchor: null, carbAnchor: null, time: 2 },
  ],
  dinner: [
    { id: "egg_noodles", name: "Soy egg noodles with broccoli", cuisine: "chinese", items: [["eggs", 3], ["wok_noodles", 1], ["broccoli", 120], ["spinach", 50], ["soy_sauce", 15], ["sesame_oil_g", 5]], proteinAnchor: "eggs", carbAnchor: "wok_noodles", time: 12 },
    { id: "hoisin_beef_noodles", name: "Hoisin beef wok noodles", cuisine: "chinese", items: [["beef_mince_5", 250], ["wok_noodles", 1], ["hoisin_sachet", 1], ["broccoli", 120], ["soy_sauce", 10]], proteinAnchor: "beef_mince_5", carbAnchor: "wok_noodles", time: 15 },
    { id: "teriyaki_salmon_rice", name: "Teriyaki salmon, rice & broccoli", cuisine: "japanese", items: [["salmon", 240], ["rice", 250], ["teriyaki_sachet", 1], ["mirin_sachet", 1], ["broccoli", 120]], proteinAnchor: "salmon", carbAnchor: "rice", time: 18, max: 1 },
    // Ready-made quarter pounders in seeded buns, which is what his orders
    // show for burger night. The broccoli version comes first so "burger on
    // Fridays" pins it: the diced sweet potato for wedges is only good for
    // 4 days, and the burgers and buns freeze.
    { id: "burger_greens", name: "Beef burger in a seeded bun with broccoli", cuisine: "american", items: [["qp_burger", 2], ["burger_bun", 2], ["broccoli", 150]], proteinAnchor: "qp_burger", carbAnchor: null, time: 12, max: 1 },
    { id: "burgers_wedges", name: "Beef burger in a seeded bun & sweet potato wedges", cuisine: "american", items: [["qp_burger", 2], ["burger_bun", 2], ["sweet_potato", 175]], proteinAnchor: "qp_burger", carbAnchor: "sweet_potato", time: 20, max: 1 },
    { id: "peri_chicken_wedges", name: "Peri-peri chicken, sweet potato & broccoli", cuisine: "simple", items: [["chicken_breast", 300], ["sweet_potato", 175], ["broccoli", 120], ["peri_sauce", 25], ["peri_rub", 4]], proteinAnchor: "chicken_breast", carbAnchor: "sweet_potato", time: 22 },
    { id: "tikka_naan", name: "Chicken tikka masala with naan", cuisine: "indian", items: [["chicken_breast", 300], ["tikka_sauce", 150], ["naan", 1], ["spinach", 100]], proteinAnchor: "chicken_breast", carbAnchor: "naan", time: 22 },
    { id: "mince_pasta", name: "Beef mince & spinach rigatoni", cuisine: "italian", items: [["beef_mince_5", 250], ["pasta", 110], ["pasta_sauce", 150], ["spinach", 100]], proteinAnchor: "beef_mince_5", carbAnchor: "pasta", time: 20 },
    { id: "chilli_naan", name: "Beef chilli with naan", cuisine: "mexican", items: [["beef_mince_5", 250], ["pasta_sauce", 150], ["spinach", 80], ["naan", 1], ["peri_rub", 4]], proteinAnchor: "beef_mince_5", carbAnchor: "naan", time: 20 },
    { id: "chicken_pasta", name: "Creamy chicken, broccoli & spinach rigatoni", cuisine: "italian", items: [["chicken_breast", 300], ["pasta", 110], ["greek_yoghurt", 60], ["broccoli", 100], ["spinach", 60]], proteinAnchor: "chicken_breast", carbAnchor: "pasta", time: 20 },
    { id: "soy_rice_dinner", name: "Soy-sesame chicken, rice, broccoli & edamame", cuisine: "japanese", items: [["chicken_breast", 300], ["rice", 250], ["broccoli", 120], ["edamame", 60], ["soy_sauce", 20], ["sesame_oil_g", 5]], proteinAnchor: "chicken_breast", carbAnchor: "rice", time: 15 },
    { id: "salmon_greens_rice", name: "Crispy-skin salmon, rice & broccoli", cuisine: "japanese", items: [["salmon", 240], ["rice", 250], ["broccoli", 120], ["soy_sauce", 10], ["sesame_oil_g", 3]], proteinAnchor: "salmon", carbAnchor: "rice", time: 18, max: 1 },
    { id: "salmon_noodles", name: "Salmon & edamame wok noodles", cuisine: "chinese", items: [["salmon", 240], ["wok_noodles", 1], ["edamame", 60], ["broccoli", 80], ["soy_sauce", 15], ["sesame_oil_g", 5]], proteinAnchor: "salmon", carbAnchor: "wok_noodles", time: 18, max: 1 },
    { id: "xo_prawn_noodles", name: "XO prawn wok noodles", cuisine: "chinese", items: [["prawns", 200], ["wok_noodles", 1], ["broccoli", 120], ["soy_sauce", 10], ["xo_sauce", 20]], proteinAnchor: "prawns", carbAnchor: "wok_noodles", time: 12 },
    { id: "prawn_fried_rice", name: "Prawn & egg fried rice", cuisine: "chinese", items: [["prawns", 200], ["eggs", 2], ["rice", 250], ["broccoli", 100], ["spinach", 50], ["olive_oil_g", 5], ["soy_sauce", 10]], proteinAnchor: "prawns", carbAnchor: "rice", time: 15 },
    { id: "beef_noodles", name: "Beef & broccoli wok noodles", cuisine: "chinese", items: [["beef_mince_5", 250], ["wok_noodles", 1], ["broccoli", 120], ["soy_sauce", 20], ["sesame_oil_g", 5]], proteinAnchor: "beef_mince_5", carbAnchor: "wok_noodles", time: 15 },
  ],
};

// The pattern engine's meals (src/lib/engine): method x flavour x protein x carb, built from the
// same catalogue. A meal that suits both slots goes to one of them by a fixed hash so each appears
// once. Gnocchi and gochujang are occasional, so they sit in the swap pool only (`optional`).
const flavourById = {};
{
  const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const eng = toTemplates();
  const both = new Map();
  for (const slot of ["lunch", "dinner"]) eng[slot].forEach((t) => both.set(t.id, (both.get(t.id) || []).concat(slot)));
  for (const [id, slots] of both) {
    const slot = slots.length === 1 ? slots[0] : (hash(id) % 2 ? "lunch" : "dinner");
    const t = eng[slot].find((x) => x.id === id);
    const optional = t.items.some(([i]) => i === "gnocchi" || i === "gochujang");
    const tpl = { id: t.id, name: t.name, cuisine: t.cuisine, items: t.items, proteinAnchor: t.proteinAnchor, carbAnchor: t.carbAnchor, time: t.time, flavour: t.engine.flavour, engine: true, ...(optional ? { optional: true } : {}) };
    templates[slot].push(tpl);
    flavourById[tpl.id] = tpl.flavour;
  }
}
/** Flavour bases in a week's lunches and dinners (Thai, Korean, Indian...). Two or three a week
 *  means two or three jars of paste, not eight. */
export const MAX_FLAVOURS = 3;
const flavoursInWeek = (week, skipDi, skipSlot) => new Set(week.flatMap((d, di) => d.meals
  .filter((m) => (m.slot === "Lunch" || m.slot === "Dinner") && !(di === skipDi && m.slot === skipSlot))
  .map((m) => flavourById[m.id]).filter(Boolean)));

// He has fruit once or twice a week, not daily. Every template with fruit in
// it, in any slot, counts towards this.
export const FRUIT_PER_WEEK = 2;
const FRUIT = new Set(["berries", "blueberries", "mango", "banana", "pineapple", "grapes", "watermelon"]);
export const hasFruit = (tpl) => (tpl?.items || []).some(([id]) => FRUIT.has(id));
export const fruitCount = (week) => week.reduce((n, d) => n + d.meals.filter(hasFruit).length, 0);

/** A meal that would be eating something past its date on day `dayIdx` of
 *  the week (0 = delivery day). Diced sweet potato on day 6, say. */
export const lateOn = (tpl, dayIdx) => (tpl?.items || []).some(([id]) => tooLate(id, dayIdx));

// ---- agreed rules (BUILD_BRIEF, MEAL_ENGINE, notes) -------------------------------------------
/** Exactly two burger meals a week, from one pack of 4 patties (2 patties and 2 buns a meal), never on
 *  consecutive days. The two hand-written burger meals are the only burger-style meals. */
export const BURGERS_MAX = 2;
export const BURGER_PATTIES = 2;
/** Eggs in at most 4 meals a week, and never more than one box of 12. */
export const EGG_MEALS_MAX = 4;
export const EGGS_MAX = 12;
/** The same meal never twice within 3 days (so never twice in a row). */
export const REPEAT_DAYS = 2;
// ---- Settings the planner respects (src/lib/settings.js holds the screen's defaults) ----------------
/** Spice, 0 none to 3 hot, by ingredient and by flavour base. A meal is as hot as its hottest part. */
const SPICE_ITEM = { gochujang: 3, harissa: 3, chipotle_paste: 3, red_curry_paste: 3, green_curry_paste: 3, peri_sauce: 2, peri_peri: 2, peri_rub: 1, tikka_sauce: 1, tikka_paste: 1, xo_sauce: 1, fajita_seasoning: 1 };
const SPICE_FLAVOUR = { korean: 2, thai: 2, mexican: 1, indian: 1, chinese: 1, middle_eastern: 2, peri: 2 };
export const spiceOf = (tpl) => Math.max(SPICE_FLAVOUR[flavourById[tpl?.id]] || 0, ...(tpl?.items || []).map(([id]) => SPICE_ITEM[id] || 0), 0);
/** Defaults let everything through, so a week built without Settings is the week built before Settings existed. */
export const PLANNER_DEFAULTS = { cookWeeknight: 30, cookWeekend: 30, cookMinWeeknight: 0, cookMinWeekend: 0, spice: 3, repeatDays: 3 };
const cfg = { ...PLANNER_DEFAULTS };
let activeDays = DAY_NAMES;
/** Sets the limits for everything that follows (swap sheets included). Returns the previous ones. */
export function setPlannerSettings(s = {}) {
  const prev = { ...cfg };
  cfg.cookWeeknight = Number(s.cookWeeknight) > 0 ? Number(s.cookWeeknight) : PLANNER_DEFAULTS.cookWeeknight;
  cfg.cookWeekend = Number(s.cookWeekend) > 0 ? Number(s.cookWeekend) : PLANNER_DEFAULTS.cookWeekend;
  cfg.cookMinWeeknight = Math.max(0, Math.min(cfg.cookWeeknight, Math.round(Number(s.cookMinWeeknight)) || 0));
  cfg.cookMinWeekend = Math.max(0, Math.min(cfg.cookWeekend, Math.round(Number(s.cookMinWeekend)) || 0));
  cfg.spice = [1, 2, 3].includes(Number(s.spice)) ? Number(s.spice) : PLANNER_DEFAULTS.spice;
  cfg.repeatDays = Math.min(14, Math.max(1, Math.round(Number(s.repeatDays)) || PLANNER_DEFAULTS.repeatDays));
  return prev;
}
/** "Not twice within N days" for lunch and dinner. Breakfast keeps the fixed 3 days: its pool is small
 *  and he eats the same granola bowl most mornings. */
const repeatSpan = (slot) => (slot === "Breakfast" ? REPEAT_DAYS : cfg.repeatDays - 1);
const isWeekend = (day) => day === "Sat" || day === "Sun";
/** Is `tpl` quick enough for that day and mild enough? Meals without a cook time (eating out) always are. */
/** The minimum cook time only shapes lunches and dinners (breakfast and snacks are quick by design), and only while
 *  it leaves a real choice: with fewer than 6 meals in a slot's range the minimum is waived for that slot. */
const mainSlotOf = {};
["lunch", "dinner"].forEach((k) => (templates[k] || []).forEach((x) => { mainSlotOf[x.id] = k; }));
const minWaived = {};
function minApplies(slot, weekend) {
  const lo = weekend ? cfg.cookMinWeekend : cfg.cookMinWeeknight, hi = weekend ? cfg.cookWeekend : cfg.cookWeeknight;
  if (!lo) return false;
  const key = `${slot}|${lo}|${hi}|${cfg.spice}`;
  if (!(key in minWaived)) minWaived[key] = (templates[slot] || []).filter((x) => !x.eatOut && (x.time || 0) >= lo && (x.time || 0) <= hi && spiceOf(x) <= cfg.spice).length < 6;
  return !minWaived[key];
}
export const suits = (tpl, day) => {
  if (!tpl || tpl.eatOut) return true;
  const we = isWeekend(day);
  if ((tpl.time || 0) > (we ? cfg.cookWeekend : cfg.cookWeeknight) || spiceOf(tpl) > cfg.spice) return false;
  const slot = mainSlotOf[tpl.id];
  return !(slot && minApplies(slot, we) && (tpl.time || 0) < (we ? cfg.cookMinWeekend : cfg.cookMinWeeknight));
};
const REPEAT_SLOTS = ["Breakfast", "Lunch", "Dinner"];
const eggsIn = (m) => (m?.items || []).filter(([id]) => id === "eggs").reduce((a, [, q]) => a + q, 0);
const hasBurger = (m) => (m?.items || []).some(([id]) => id === "qp_burger");
/** The main proteins that count towards "at least 3 a week": chicken, 5% mince, salmon or prawns
 *  (one of them a week, alternating) and a burger (once). Eggs do not count: they are the cheap filler. */
export const MEAT_KINDS = { chicken_breast: "chicken", beef_mince_5: "mince", salmon: "fish", prawns: "fish", qp_burger: "burger" };
export const meatKinds = (week) => new Set(Object.keys(proteinCounts(week)).map((p) => MEAT_KINDS[p]).filter(Boolean));

/** Counts of each agreed rule broken in `week` (0 everywhere = clean). `pinned` meals are exempt:
 *  he asked for those. */
export function ruleBreaks(week, pins = []) {
  const pinned = (d, m) => pins.some((p) => p.day === d.day && p.slot === m.slot);
  const b = { burgers: 0, burgerDays: 0, eggMeals: 0, eggs: 0, repeats: 0, meats: 0, overUsed: 0, fish: 0 };
  const all = week.flatMap((d, di) => d.meals.map((m) => ({ d, di, m })));
  const bd = [...new Set(all.filter((x) => hasBurger(x.m)).map((x) => x.di))].sort((a, c) => a - c);
  b.burgers = Math.abs(all.filter((x) => hasBurger(x.m)).length - BURGERS_MAX);
  b.burgerDays = bd.filter((v, i) => i && v - bd[i - 1] === 1).length;
  const eggMeals = all.filter((x) => eggsIn(x.m) > 0);
  b.eggMeals = Math.max(0, eggMeals.length - EGG_MEALS_MAX);
  b.eggs = Math.max(0, eggMeals.reduce((a, x) => a + eggsIn(x.m), 0) - EGGS_MAX);
  const reps = all.filter((x) => REPEAT_SLOTS.includes(x.m.slot) && !x.m.eatOut && !x.m.dropped);
  for (let i = 0; i < reps.length; i++) for (let j = i + 1; j < reps.length; j++) {
    if (reps[i].m.id === reps[j].m.id && Math.abs(reps[i].di - reps[j].di) <= repeatSpan(reps[i].m.slot) && !pinned(reps[i].d, reps[i].m) && !pinned(reps[j].d, reps[j].m)) b.repeats++;
  }
  b.meats = Math.max(0, 3 - meatKinds(week).size);
  // No protein past its meal limit (3 lunches/dinners; chicken 4; burgers 2).
  Object.entries(proteinCounts(week)).forEach(([p, n]) => { if (n > proteinMax(p, cookedSlots(week))) b.overUsed += n - proteinMax(p, cookedSlots(week)); });
  // One fish a week: salmon or prawns, not both.
  b.fish = PREMIUM.filter((p) => proteinCounts(week)[p]).length > 1 ? 1 : 0;
  return b;
}
export const ruleBreakTotal = (week, pins) => Object.values(ruleBreaks(week, pins)).reduce((a, n) => a + n, 0);

/** Would `tpl` in `slot` on day `di` break burgers, eggs or repeats? (Meat kinds are a whole-week
 *  property and are scored, not gated, so a swap can still trade one meat for another.) */
function breaksAgreed(week, di, slot, tpl) {
  const cur = week[di]?.meals.find((m) => m.slot === slot);
  const others = week.flatMap((d, i) => d.meals.map((m) => ({ i, m, self: i === di && m.slot === slot }))).filter((x) => !x.self);
  if (hasBurger(tpl) && others.filter((x) => hasBurger(x.m)).length + 1 > BURGERS_MAX) return true;
  if (hasBurger(tpl) && others.some((x) => hasBurger(x.m) && Math.abs(x.i - di) <= 1)) return true;
  const e = eggsIn(tpl);
  if (e > 0) {
    const eo = others.filter((x) => eggsIn(x.m) > 0);
    if (eo.length + 1 > EGG_MEALS_MAX || eo.reduce((a, x) => a + eggsIn(x.m), 0) + e > EGGS_MAX) return true;
  }
  if (REPEAT_SLOTS.includes(slot) && !tpl.eatOut && !tpl.dropped
    && others.some((x) => REPEAT_SLOTS.includes(x.m.slot) && Math.abs(x.i - di) <= repeatSpan(slot) && x.m.id === tpl.id)) return true;
  void cur;
  return false;
}

function agreedBlocked(placed, di, slot, tpl, skipRepeat = false) {
  if (!suits(tpl, activeDays[di])) return true;
  const others = placed.filter((x) => !(x.di === di && x.slot === slot));
  if (hasBurger(tpl) && others.filter((x) => hasBurger(x.m)).length + 1 > BURGERS_MAX) return true;
  if (hasBurger(tpl) && others.some((x) => hasBurger(x.m) && Math.abs(x.di - di) <= 1)) return true;
  const e = eggsIn(tpl);
  if (e > 0) {
    const eo = others.filter((x) => eggsIn(x.m) > 0);
    if (eo.length + 1 > EGG_MEALS_MAX || eo.reduce((a, x) => a + eggsIn(x.m), 0) + e > EGGS_MAX) return true;
  }
  return !skipRepeat && REPEAT_SLOTS.includes(slot) && others.some((x) => REPEAT_SLOTS.includes(x.slot) && Math.abs(x.di - di) <= repeatSpan(slot) && x.m.id === tpl.id);
}

/** Can `tpl` go in `slot` on day `di` of `week` without food going off or
 *  the week going over its fruit? Every pass that moves meals asks this. */
export function fitsDay(week, di, slot, tpl) {
  if (lateOn(tpl, di)) return false;
  if (!suits(tpl, week[di]?.day)) return false;
  if (breaksAgreed(week, di, slot, tpl)) return false;
  if ((slot === "Lunch" || slot === "Dinner") && tpl.flavour) {
    const have = flavoursInWeek(week, di, slot);
    if (!have.has(tpl.flavour) && have.size >= MAX_FLAVOURS) return false;
  }
  if (slot === "Lunch" || slot === "Dinner") {
    const p = mainProtein(tpl);
    const cur = week[di]?.meals.find((m) => m.slot === slot);
    if (p && mainProtein(cur) !== p && (proteinCounts(week)[p] || 0) + 1 > proteinMax(p)) return false;
    if (PREMIUM.includes(p) && mainProtein(cur) !== p) {
      const other = PREMIUM.find((x) => x !== p);
      if ((proteinCounts(week)[other] || 0) > (mainProtein(cur) === other ? 1 : 0)) return false;
    }
  }
  if (!hasFruit(tpl)) return true;
  const cur = week[di]?.meals.find((m) => m.slot === slot);
  return fruitCount(week) - (hasFruit(cur) ? 1 : 0) + 1 <= FRUIT_PER_WEEK;
}

/** A meal he's eating out for. It's a real slot on the plan so the day reads
 *  honestly, but it has no ingredients, costs nothing, and no pass that
 *  moves meals around will touch it. */
export const EAT_OUT = { id: "eating_out", name: "Eating out", items: [], eatOut: true, time: 0, proteinAnchor: null, carbAnchor: null };

/** A slot he has switched off in Settings. Open like a meal out: nothing bought, no pass fills it. */
export const NOT_PLANNED = { ...EAT_OUT, id: "not_planned", name: "Not planned", notPlanned: true };

/** What share of a day's calories and protein each meal carries, measured
 *  over 210 generated days at £68. A day with dinner out aims for the rest of
 *  the day's usual amount, not a full day squeezed into the other meals. */
const OUT_SHARE = {
  Breakfast: { kcal: 0.24, protein: 0.17 },
  Lunch: { kcal: 0.32, protein: 0.33 },
  Dinner: { kcal: 0.26, protein: 0.28 },
};

/** "Sat Dinner" -> { day: "Sat", slot: "Dinner" } */
export function parseOut(list = []) {
  return (list || []).map((x) => {
    const [day, slot] = String(x).split(/[\s:]+/);
    return day && slot ? { day, slot: slot.charAt(0).toUpperCase() + slot.slice(1).toLowerCase() } : null;
  }).filter(Boolean);
}

/** The day's targets once any eaten-out meal is taken off. */
export function dayTargets(targets, meals = []) {
  const out = meals.filter((m) => m?.eatOut && !m.home);
  const homeK = meals.filter((m) => m?.home).reduce((s, m) => s + (m.kcal || 0), 0);
  const homeP = meals.filter((m) => m?.home).reduce((s, m) => s + (m.protein || 0), 0);
  if (!out.length && !homeK) return targets;
  if (!out.length) return { ...targets, targetKcal: Math.max(0, Math.round(targets.targetKcal - homeK)), protein: Math.max(0, Math.round(targets.protein - homeP)) };
  const k = out.reduce((a, m) => a + (OUT_SHARE[m.slot]?.kcal ?? 0.3), 0);
  const p = out.reduce((a, m) => a + (OUT_SHARE[m.slot]?.protein ?? 0.3), 0);
  return { ...targets, targetKcal: Math.max(0, Math.round(targets.targetKcal * (1 - k) - homeK)), protein: Math.max(0, Math.round(targets.protein * (1 - p) - homeP)) };
}

/** Home meals for the week. A home meal is a slot left open like eating out (no pass fills it) that carries its
 *  own food: two freezer dishes and two parathas, or one dish with a sweet potato side. Never two dishes of one
 *  family, never two meats; the carb after the parathas is jasmine rice or naan, and that, with any sweet
 *  potato, goes on the shop list because the meal's `items` hold it. Macros are the sum of the parts. One a day at
 *  most, three a week by default, paced so the stock lasts to the end of the window.
 *  home: { varieties, counts, perWeek, weeksLeft?, ordinal? }  ->  [{ day, slot, meal }]
 *  With `weeksLeft` (set by homePlanOptions) the number is paced from the stock that is left; without it
 *  `perWeek` is taken as asked, limited only by the packets that exist. */
export const HOME_MAX = 5;
const HOME_CARB_ITEMS = { rice: [["rice", 250]], naan: [["naan", 1]], parathas: [] };
const SIDE_ITEMS = [["sweet_potato", 175]];
/** One home meal from its freezer packets, the carb ("parathas" | "rice" | "naan") and whether a sweet potato side goes
 *  with it. `items` holds what has to be bought (rice, naan, sweet potato), so the shop list follows the meal. */
export function makeHomeMeal(varieties, packets, carb, side) {
  const items = [...(HOME_CARB_ITEMS[carb] || []), ...(side ? SIDE_ITEMS : [])];
  const mac = packetMacros(packets, varieties), extra = macrosForItems(items);
  const dishes = packets.filter((k) => varieties.find((v) => v.id === k.varietyId)?.kind !== "carb");
  const names = dishes.map((k, q) => (q ? k.name.charAt(0).toLowerCase() + k.name.slice(1) : k.name)).join(" + ");
  return { id: `home_${dishes.map((k) => k.varietyId).join("_")}`, name: `${names} + ${carb}${side ? " + sweet potato" : ""} · from home`, items, eatOut: true, home: true,
    packets, carb, side: side ? "sweet_potato" : null, kcal: Math.round(mac.kcal + extra.kcal), protein: Math.round(mac.protein + extra.protein),
    packetKcal: mac.kcal, packetProtein: mac.protein, time: 3, proteinAnchor: null, carbAnchor: null };
}
export function planHomeMeals(home, days = DAY_NAMES, busy = [], taken = {}) {
  if (!home?.varieties?.length) return [];
  const counts = { ...home.counts };
  for (const [k, n] of Object.entries(taken)) counts[k] = (counts[k] || 0) - n;
  const asked = Math.max(0, Math.min(HOME_MAX, Math.round(home.perWeek ?? HOME_PER_WEEK)));
  let meals = asked, paired = asked;
  if (home.weeksLeft != null && home.auto !== false) {
    const pace = paceWeek({ varieties: home.varieties, counts, weeksLeft: home.weeksLeft, perWeek: asked });
    meals = pace.meals; paired = pace.paired;
  }
  const composed = composeHomeMeals({ varieties: home.varieties, counts, meals, paired, ordinal: home.ordinal || 0 })
    .sort((x, y) => (y.side ? 1 : 0) - (x.side ? 1 : 0));          // sweet-potato meals first: they keep for four days only
  // Spread over the week: day 1, 3, 5 for three; then the other days. One per day, alternating dinner and lunch.
  const span = Math.max(0, Math.min(days.length, home.daysUsable ?? days.length));   // the last week can run past the end date
  const n = Math.min(composed.length, span);
  if (!n) return [];
  const wanted = [...Array(n)].map((_, i) => Math.min(span - 1, Math.round(((i + 0.5) * span) / n - 0.5)));
  const spare = [...Array(days.length).keys()];
  const out = [];
  const usedDay = new Set();
  composed.slice(0, n).forEach((c, i) => {
    const tryOrder = [wanted[i], ...spare.slice(0, span).sort((x, y) => Math.abs(x - wanted[i]) - Math.abs(y - wanted[i]))].filter((d, k, arr) => arr.indexOf(d) === k);
    for (const di of tryOrder) {
      if (usedDay.has(di)) continue;
      const slots = i % 2 === 0 ? ["Dinner", "Lunch"] : ["Lunch", "Dinner"];
      const slot = slots.find((s) => !busy.some((o) => o.day === days[di] && o.slot === s));
      if (!slot) continue;
      if (c.side && tooLate("sweet_potato", di)) continue;
      usedDay.add(di);
      out.push({ day: days[di], slot, meal: makeHomeMeal(home.varieties, c.packets, c.carb, c.side) });
      return;
    }
  });
  return out.sort((x, y) => days.indexOf(x.day) - days.indexOf(y.day));
}

/** A saved week must never hold a home meal the freezer cannot fill. Walk the days that are still to come, oldest
 *  first, against the stock that is really there: a home meal whose dishes were eaten off-plan or given away is
 *  swapped for another valid pair, or for a simple cooked meal, and the change is reported. Meals already cooked
 *  or logged (`isLogged(day, slot)`) and days before `fromDay` are never touched.
 *  home: { varieties, counts }  ->  { week, notes } */
export function reconcileHomeMeals(week, home, targets, { fromDay = 0, isLogged = () => false, blocked = {} } = {}) {
  const left = { ...home.counts };
  const notes = [];
  const out = week.map((d) => ({ ...d, meals: [...d.meals] }));
  const fits = (m) => (m.packets || []).every((k) => (left[k.varietyId] || 0) >= k.n);
  const take = (m) => (m.packets || []).forEach((k) => { left[k.varietyId] -= k.n; });
  out.forEach((d, di) => {
    if (di < fromDay) return;
    d.meals.forEach((m, mi) => {
      if (!m.home || isLogged(d.day, m.slot)) return;
      if (fits(m)) { take(m); return; }
      // another pair from what is there, on the same slot
      const alt = composeHomeMeals({ varieties: home.varieties, counts: left, meals: 1, paired: 1, ordinal: di })[0]
        || composeHomeMeals({ varieties: home.varieties, counts: left, meals: 1, paired: 0, ordinal: di })[0];
      if (alt) {
        const nm = { ...makeHomeMeal(home.varieties, alt.packets, alt.carb, alt.side) };
        take(nm); d.meals[mi] = nm;
        notes.push(`${d.day} ${m.slot.toLowerCase()}: the freezer no longer has what ${m.name.replace(" · from home", "")} needed, so it is now ${nm.name.replace(" · from home", "")}.`);
        return;
      }
      const tpl = cheapestTemplate(m.slot.toLowerCase(), blocked, null, (t) => !lateOn(t, di));
      if (!tpl) return;
      const nd = setMealOnDay(d, m.slot, tpl, targets);
      out[di] = { ...d, ...nd }; notes.push(`${d.day} ${m.slot.toLowerCase()}: the freezer has no pair left for ${m.name.replace(" · from home", "")}, so it is now ${tpl.name}. The shop list changes with it.`);
    });
  });
  const fixed = out.map((d) => ({ ...d, totals: d.meals.reduce((s, m) => ({ kcal: Math.round(s.kcal + (m.kcal || 0)), protein: Math.round(s.protein + (m.protein || 0)) }), { kcal: 0, protein: 0 }) }));
  return { week: fixed, notes };
}

/** The main protein of a meal, for variety. Chicken, mince, burgers, salmon, prawns, eggs. */
const MAIN_PROTEINS = ["chicken_breast", "beef_mince_5", "qp_burger", "salmon", "prawns", "eggs"];
export const mainProtein = (tpl) => {
  if (!tpl || tpl.eatOut) return null;
  const ids = (tpl.items || []).map(([id]) => id);
  if (tpl.proteinAnchor && MAIN_PROTEINS.includes(tpl.proteinAnchor)) return tpl.proteinAnchor;
  return MAIN_PROTEINS.find((p) => ids.includes(p)) || null;
};
/** No protein more than this many lunches and dinners a week. */
export const PROTEIN_MAX_MEALS = 3;
/** Eggs get a fourth: with salmon and prawns taking turns there are only five proteins for 14 meals,
 *  so three each cannot fill a week. Eggs are the cheapest and the only one that is not a pack. */
/** Chicken and mince may reach 4 meals: 4 x 300g is 1.2kg of two 650g packs, and 4 x 250g is exactly two 500g packs.
 *  Without that, five proteins cannot fill 14 lunches and dinners once eggs are capped at 4 meals and burgers at 1. */
/** The fixed week: 14 lunch and dinner slots, 5 home packets and 9 cooked, and the 9 are chicken 2, mince 2,
 *  burgers 2, salmon 1, prawns 1, one simple (egg) meal. With fewer home packets the extra cooked slots go to
 *  chicken, mince and the simple meal, so a week never needs more than the same five proteins. */
export const structureCaps = (cooked = 14) => {
  const extra = Math.max(0, cooked - 9);
  // 3 home meals + 11 cooked: chicken 2, mince 2, burgers 2, salmon 1, prawns 1 and the two extra cheap meals are eggs/simple.
  if (cooked <= 11) return { chicken: 2, mince: 2, simple: Math.min(EGG_MEALS_MAX, 1 + extra), burger: BURGERS_MAX, salmon: 1, prawns: 1 };
  return { chicken: 2 + Math.min(2, Math.ceil(extra * 0.4)), mince: 2 + Math.min(2, Math.ceil(extra * 0.4)), simple: Math.min(EGG_MEALS_MAX, 1 + Math.ceil(extra * 0.4)), burger: BURGERS_MAX, salmon: 1, prawns: 1 };
};
let activeCooked = 14;
export const proteinMax = (p, cooked = activeCooked) => {
  const c = structureCaps(cooked);
  return p === "eggs" ? c.simple : p === "qp_burger" ? c.burger : p === "chicken_breast" ? c.chicken : p === "beef_mince_5" ? c.mince : p === "salmon" ? c.salmon : p === "prawns" ? c.prawns : PROTEIN_MAX_MEALS;
};
export const cookedSlots = (week) => week.reduce((n, d) => n + d.meals.filter((m) => (m.slot === "Lunch" || m.slot === "Dinner") && !m.eatOut).length, 0);
/** Salmon (£4.55 a meal) and prawns (£3 a meal) are the treats. At £65 a week there is room for one
 *  pack of one of them, so a week has salmon or prawns, not both. */
export const PREMIUM = [];   // salmon and prawns now each get one meal a week (see structureCaps)
/** Chicken beyond this many meals means a second pack; prefer to stay at 2 (one 650g pack). */
export const CHICKEN_PREFER = 2;
export function proteinCounts(week) {
  const c = {};
  week.forEach((d) => d.meals.forEach((m) => {
    if (m.slot !== "Lunch" && m.slot !== "Dinner") return;
    const p = mainProtein(m);
    if (p) c[p] = (c[p] || 0) + 1;
  }));
  return c;
}

/** How many times a template may appear in a week. */
const maxUses = (tpl) => tpl.max ?? 2;

function macrosForItems(items) {
  return items.reduce(
    (acc, [id, qty]) => {
      const ing = lookup(id);
      if (!ing) return acc;
      const isPerUnit = ing.unit === "each" || ing.unit === "scoop";
      const kcal = isPerUnit ? (ing.kcalPerUnit ?? ing.kcal) * qty : (ing.kcal * qty) / 100;
      const protein = isPerUnit ? (ing.proteinPerUnit ?? ing.protein) * qty : (ing.protein * qty) / 100;
      return { kcal: acc.kcal + kcal, protein: acc.protein + protein };
    },
    { kcal: 0, protein: 0 }
  );
}

function templateCost(items) {
  return items.reduce((s, [id, qty]) => s + estimateItemCost(id, qty), 0);
}

/** What adding `tpl` costs given everything already planned this week
 *  (`basket`: ingredient -> quantity). Packs are bought whole, so the second
 *  burger out of a 4-pack is nearly free and the first one carries the pack.
 *  This is what makes the planner reuse what it has opened instead of buying a
 *  tub of guacamole for 30g. */
function marginalCost(tpl, basket) {
  return tpl.items.reduce((sum, [id, qty]) => {
    if (id === "whey") return sum;
    const have = basket[id] || 0;
    return sum + weekCostOf(id, have + qty) - weekCostOf(id, have);
  }, 0);
}

/** Most nights there isn't time to cook, so quick meals are favoured and
 *  anything 25 minutes or over has to be much cheaper to get picked. */
function speedWeight(time = 20) {
  return time <= 5 ? 1.8 : time <= 12 ? 1.5 : time <= 18 ? 1.2 : time <= 22 ? 1 : time < 30 ? 0.6 : 0.3;
}

function addToBasket(basket, tpl) {
  tpl.items.forEach(([id, qty]) => { if (id !== "whey") basket[id] = (basket[id] || 0) + qty; });
}

/** Uses something freezable after it would have gone off in the fridge, so
 *  it means freezing a portion on delivery day. Fine, but a little less
 *  likely to be picked than the same meal earlier in the week. */
const needsFreezing = (tpl, dayIdx) => tpl.items.some(([id]) => {
  const p = products[id];
  return p?.freezable && p.life !== undefined && dayIdx > p.life;
});

function pickNonRepeating(list, useCount, expensiveCount, basket = {}, blockedIds = [], ok = () => true, dayIdx = 0, hard = () => true, mid = () => true, safe = () => true) {
  // Dislikes are absolute. Freshness and the fruit limit only give way if
  // literally nothing else is left in the slot.
  const unblocked = list.filter((t) => !blockedIds.includes(t.id));
  const fits = unblocked.filter(ok);
  // If nothing satisfies everything, drop the soft limits (flavours, fruit, freshness) before the agreed rules.
  // Order of giving way: flavour limit first, then freshness and fruit, and the agreed rules last.
  const tier = [fits, unblocked.filter(mid), unblocked.filter(safe), unblocked.filter(hard)].find((l) => l.length);
  const allowed = tier || unblocked;
  const capped = (t) => t.items.some(([id]) => WEEKLY_CAP[id] && (expensiveCount[id] || 0) >= WEEKLY_CAP[id]);
  const options = allowed.filter((t) => (useCount[t.id] || 0) < maxUses(t) && !capped(t));
  // Never fall back to the full list — a disliked meal must never be planned.
  const finalPool = options.length ? options : (allowed.filter((t) => !capped(t)).length ? allowed.filter((t) => !capped(t)) : (allowed.length ? allowed : list));

  // Weighted by true marginal cost and by speed. Repeats get a mild nudge
  // away, so reuse comes from cheap packs rather than the same dish forever.
  const weights = finalPool.map((t) => {
    const cost = marginalCost(t, basket);
    const repeat = Math.pow(0.7, useCount[t.id] || 0);
    const freeze = needsFreezing(t, dayIdx) ? 0.85 : 1;
    return (speedWeight(t.time) * repeat * freeze) / Math.pow(Math.max(cost, 0.4), 1.5);
  });
  const total = weights.reduce((a, w) => a + w, 0);
  let r = Math.random() * total;
  for (let i = 0; i < finalPool.length; i++) {
    r -= weights[i];
    if (r <= 0) return finalPool[i];
  }
  return finalPool[finalPool.length - 1];
}

function scaleItem(items, anchorId, factor) {
  if (!anchorId) return items;
  return items.map(([id, qty]) => {
    if (id !== anchorId) return [id, qty];
    const ing = lookup(id);
    const isPerUnit = ing.unit === "each" || ing.unit === "scoop";
    let scaled = isPerUnit
      ? Math.max(1, Math.round(qty * factor))
      : Math.max(20, Math.round((qty * factor) / 10) * 10);
    const cap = INGREDIENT_MAX_G[id];
    if (cap !== undefined) scaled = Math.min(scaled, cap);
    if (INGREDIENT_MIN_G[id] !== undefined) scaled = Math.max(scaled, INGREDIENT_MIN_G[id]);
    return [id, scaled];
  });
}

// If a meal still exceeds its slot ceiling after scaling, walk its carb anchor
// back down until it fits. Protein is never reduced — hitting protein matters more.
function capMealCalories(meal) {
  const ceiling = SLOT_KCAL_CEILING[meal.slot];
  if (!ceiling || !meal.carbAnchor) return meal.items;
  let items = meal.items;
  for (let i = 0; i < 12; i++) {
    const { kcal } = macrosForItems(items);
    if (kcal <= ceiling) break;
    items = items.map(([id, qty]) => {
      if (id !== meal.carbAnchor) return [id, qty];
      const ing = lookup(id);
      const isPerUnit = ing.unit === "each" || ing.unit === "scoop";
      const reduced = isPerUnit ? Math.max(1, qty - 1) : Math.max(20, qty - 20);
      return [id, reduced];
    });
  }
  return items;
}

function buildDayMeals(b, l, s, d, fullTargets, dessert) {
  const targets = dayTargets(fullTargets, [
    b && { ...b, slot: "Breakfast" }, l && { ...l, slot: "Lunch" }, d && { ...d, slot: "Dinner" },
  ]);
  const rawMeals = [
    { slot: "Breakfast", ...b, items: [...b.items] },
    { slot: "Lunch", ...l, items: [...l.items] },
    { slot: "Snack", ...s, items: [...s.items] },
    { slot: "Shake", name: "Whey shake", items: [["whey", WHEY_SCOOPS]], proteinAnchor: null, carbAnchor: null, standalone: true },
    { slot: "Dinner", ...d, items: [...d.items] },
    ...(dessert ? [{ slot: "Dessert", ...dessert, items: [...dessert.items] }] : []),
  ];

  const scalable = new Set(["Breakfast", "Lunch", "Dinner"]); // Snack/Shake/Dessert stay as-is

  // --- Pass 1: scale each meal's declared PROTEIN anchor toward the protein target.
  // Meals with no protein anchor (e.g. oats, salads) are left alone rather than
  // having an unrelated ingredient inflated — this was the 838-kcal-oats bug.
  const base = rawMeals.reduce((a, m) => {
    const mm = m.home ? { kcal: 0, protein: 0 } : macrosForItems(m.items);   // a home meal is already taken off the targets
    return { kcal: a.kcal + mm.kcal, protein: a.protein + mm.protein };
  }, { kcal: 0, protein: 0 });

  const proteinScale = Math.min(1.7, Math.max(0.8, targets.protein / Math.max(base.protein, 1)));

  const pass1 = rawMeals.map((m) =>
    scalable.has(m.slot) && m.proteinAnchor
      ? { ...m, items: scaleItem(m.items, m.proteinAnchor, proteinScale) }
      : m
  );

  // --- Pass 2: scale each meal's declared CARB anchor to close the remaining calorie gap.
  const after1 = pass1.reduce((a, m) => {
    const mm = m.home ? { kcal: 0, protein: 0 } : macrosForItems(m.items);
    return { kcal: a.kcal + mm.kcal, protein: a.protein + mm.protein };
  }, { kcal: 0, protein: 0 });

  const gap = targets.targetKcal - after1.kcal;
  const carbScale = Math.min(1.8, Math.max(0.7, 1 + gap / Math.max(after1.kcal, 1)));

  const meals = pass1.map((m) => {
    const scaledItems = m.slot === "Breakfast" && m.carbAnchor ? scaleItem(m.items, m.carbAnchor, carbScale) : m.items;
    const items = m.home ? scaledItems : capMealCalories({ ...m, items: scaledItems });
    const mac = macrosForItems(items);
    // a home meal is its freezer dishes plus the carb or side that goes on the list
    return { ...m, items, ...(m.home ? { kcal: Math.round((m.packetKcal || 0) + mac.kcal), protein: Math.round((m.packetProtein || 0) + mac.protein) } : mac) };
  });

  const totals = meals.reduce((a, m) => ({ kcal: a.kcal + m.kcal, protein: a.protein + m.protein }), { kcal: 0, protein: 0 });
  return { meals, totals: { kcal: Math.round(totals.kcal), protein: Math.round(totals.protein) } };
}

// After the week is built, if it costs more than the budget, repeatedly swap the
// single priciest lunch/dinner for the cheapest available alternative in that slot
// until the whole week's grocery total fits — or we run out of cheaper options.
/** What the week actually costs to shop for. `leftovers` is what's already in the
 *  pantry; passing it makes the cap measure real spend rather than a full shop.
 *  Everything that checks the budget goes through here so the basis can't drift. */
/** "Till" mode: the cap is what he pays at checkout that week, with what is already in the pantry taken off
 *  and no staple spread over weeks. Set for the length of one generateWeek call when `options.steady` is
 *  true (every shop after the first, which is allowed to go over for the cupboard stock-up). */
const KCAL_PULL = 0.004;
const costMode = { till: false };
export const weekCost = (week, leftovers = {}) => weeklyCostOf(week, leftovers, [], costMode.till);

/** Close what's left of each day's calorie and protein gap with cheap
 *  fillers already in its meals, a step at a time, never past the cap.
 *  Run after generation and after every trim, so a day rebuilt by a swap
 *  gets topped up too: swapped days used to land ~150 kcal short. */
function topUp(week, targets, budgetCap, leftovers = {}) {
  // Every bump is checked against the real weekly cost before it's kept.
  // Milk, sourdough and peanut butter are about 0.2p a kcal; rice pouches
  // and granola nearer 0.3p.
  const CHEAP_FILLERS = ["sourdough", "milk", "peanut_butter_g", "greek_yoghurt", "granola", "eggs"];
  let runningWeek = week;
  return week.map((day, dayIdx) => {
    let meals = day.meals;
    const dt = dayTargets(targets, meals);
    // The loop bound is a safety net, not a limit: it's far more steps than
    // any day needs. The day stops when it reaches its target.
    for (let pass = 0; pass < 80; pass++) {
      const tot = meals.reduce((a, m) => ({ kcal: a.kcal + m.kcal, protein: a.protein + m.protein }), { kcal: 0, protein: 0 });
      // This stopped at 92%, then 98%. Neither was a reason, just a number:
      // the day now goes all the way to its target.
      // Priorities: budget, protein, variety, then calories. The plan is not
      // padded to close a calorie gap (he eats more than he plans, and logs it);
      // it only tops up while protein is short.
      // Goals steer the plan: past protein it keeps filling while the day is more than 3% short of its
      // calories (weight, training days, goal and pinned calories all move dt.targetKcal). The budget
      // check below still wins, so a target the cap cannot pay for shows as a shortfall.
      if (tot.protein >= dt.protein && tot.kcal >= dt.targetKcal * 0.97) break;

      let bumped = false;
      const nextMeals = meals.map((m) => {
        if (bumped || m.slot === "Shake" || m.slot === "Snack") return m;
        const ceiling = SLOT_KCAL_CEILING[m.slot] || 900;
        if (m.kcal >= ceiling) return m;
        const target = m.items.find(([id]) => CHEAP_FILLERS.includes(id));
        if (!target) return m;
        const [fid, fqty] = target;
        const ing = lookup(fid);
        const isPerUnit = ing.unit === "each";
        const cap = INGREDIENT_MAX_G[fid] ?? (isPerUnit ? 5 : 400);
        if (fqty >= cap) return m;
        const step = isPerUnit ? 1 : fid === "milk" ? 50 : fid === "rice" ? 125 : 20;
        const next = Math.min(cap, fqty + step);
        const items = m.items.map(([id, q]) => (id === fid ? [id, next] : [id, q]));
        // Only worth it if it brings the day closer to its calories (or
        // protein is still short). Otherwise a 180-kcal half pouch on a day
        // 40 short would overshoot further than it fixed.
        const after = tot.kcal - m.kcal + macrosForItems(items).kcal;
        if (tot.protein >= dt.protein && Math.abs(after - dt.targetKcal) >= Math.abs(tot.kcal - dt.targetKcal)) return m;
        bumped = true;
        return { ...m, items, ...macrosForItems(items) };
      });
      if (!bumped) break;

      // Would this bump push the whole week over budget? Check the real total,
      // not just this day — only keep it if it doesn't.
      const snapshot = runningWeek.map((d, i) => (i === dayIdx ? { ...d, meals: nextMeals } : d));
      if (weekCost(snapshot, leftovers) > budgetCap) break;
      meals = nextMeals;
    }
    meals = shaveToTarget(meals, dt);
    const totals = meals.reduce((a, m) => ({ kcal: a.kcal + m.kcal, protein: a.protein + m.protein }), { kcal: 0, protein: 0 });
    const result = { day: day.day, meals, totals: { kcal: Math.round(totals.kcal), protein: Math.round(totals.protein) } };
    runningWeek = runningWeek.map((d, i) => (i === dayIdx ? result : d));
    return result;
  });
}

/** The other direction: a day more than 3% over its calories (a cut, a lighter weight, a lower pin), or over
 *  120% of its protein while above calories, gives up filler portions first, then protein portions, one step
 *  at a time. Protein never drops under its target, granola stays at its box-a-week 50 g, and fixed
 *  portions (INGREDIENT_MIN_G) are never cut through. */
function shaveToTarget(meals, dt) {
  const SHAVE = ["milk", "peanut_butter_g", "sourdough", "greek_yoghurt", "eggs"];
  const sum = (ms) => ms.reduce((a, m) => ({ kcal: a.kcal + m.kcal, protein: a.protein + m.protein }), { kcal: 0, protein: 0 });
  let cur = meals;
  for (let pass = 0; pass < 60; pass++) {
    const tot = sum(cur);
    const overK = tot.kcal > dt.targetKcal * 1.03;
    const overP = tot.protein > dt.protein * 1.2 && tot.kcal > dt.targetKcal;
    if (!overK && !overP) break;
    let best = null;
    cur.forEach((m, mi) => {
      if (m.slot === "Shake" || m.slot === "Snack" || m.home || m.eatOut) return;
      m.items.forEach(([id, q], ii) => {
        if (!(SHAVE.includes(id) || (overP && id === m.proteinAnchor))) return;
        const ing = lookup(id); if (!ing) return;
        const each = ing.unit === "each";
        const floor = Math.max(INGREDIENT_MIN_G[id] ?? 0, each ? 1 : 20);
        const step = each ? 1 : id === "milk" ? 50 : 20;
        if (q - step < floor) return;
        const items = m.items.map(([x, y], j) => (j === ii ? [x, q - step] : [x, y]));
        const mac = macrosForItems(items);
        const after = { kcal: tot.kcal - m.kcal + mac.kcal, protein: tot.protein - m.protein + mac.protein };
        if (after.protein < dt.protein) return;
        const score = Math.abs(after.kcal - dt.targetKcal);
        if (!best || score < best.score) best = { mi, items, mac, score };
      });
    });
    if (!best) break;
    cur = cur.map((m, i) => (i === best.mi ? { ...m, items: best.items, ...best.mac } : m));
  }
  return cur;
}

/** Shave the priciest protein portions until the shop fits. Only portions move,
 *  never which meal sits on which day, so this is safe to run after pins have
 *  been asserted and over a meal the user explicitly asked for. */
export function trimToBudget(week, targets, budgetCap, { leftovers = {}, floor = 130, passes = 25, hard = false } = {}) {
  let planned = week;
  for (let pass = 0; pass < passes; pass++) {
    if (weekCost(planned, leftovers) <= budgetCap) break;
    planned = planned.map((day) => {
      const meals = day.meals.map((m) => {
        if (!m.proteinAnchor) return m;
        const ing = lookup(m.proteinAnchor);
        if (!ing || ing.unit === "each" || ing.unit === "scoop") return m;
        const unitCost = estimateItemCost(m.proteinAnchor, 100);
        // `hard` is the last-resort rate: cutting portions further is a much
        // smaller loss than swapping meals out, which is what makes a week bland.
        const cutRate = hard
          ? (unitCost > 2 ? 0.85 : unitCost > 1 ? 0.9 : 0.95)
          : (unitCost > 2 ? 0.88 : unitCost > 1 ? 0.93 : 0.97); // trim pricey proteins faster
        const items = m.items.map(([id, qty]) =>
          id === m.proteinAnchor ? [id, Math.max(floor, (hard ? HARD_MIN_G : INGREDIENT_MIN_G)[id] ?? 0, Math.round((qty * cutRate) / 10) * 10)] : [id, qty]
        );
        return { ...m, items, ...macrosForItems(items) };
      });
      const totals = meals.reduce((a, m) => ({ kcal: a.kcal + m.kcal, protein: a.protein + m.protein }), { kcal: 0, protein: 0 });
      return { day: day.day, meals, totals: { kcal: Math.round(totals.kcal), protein: Math.round(totals.protein) } };
    });
  }
  return topUp(planned, targets, budgetCap, leftovers);
}

/** Cheapest template the rules allow in a slot. Shared by the last-resort paths
 *  in both generation and swap rebalancing so they agree on what "cheapest" is. */
export function cheapestTemplate(slot, blocked = {}, exclude = null, ok = null) {
  const all = (templates[slot] || []).filter((t) => !t.optional);
  let allowed = all.filter((t) => !(blocked[slot] || []).includes(t.id));
  if (ok && allowed.some(ok)) allowed = allowed.filter(ok);
  if (exclude) allowed = allowed.filter((t) => !exclude.has(t.id));
  const list = allowed.length ? allowed : (exclude ? [] : all);
  return [...list].sort((a, b) => templateCost(a.items) - templateCost(b.items))[0] || null;
}

/** A day made of meals exactly as given, with no portion scaling: the days between two shops, when only what Pantry and
 *  the freezer hold can be used. `chosen` maps Breakfast / Lunch / Dinner to a template or home meal, or null when
 *  nothing can be made (the slot shows as "Nothing to make"). Snack and dessert are left out. */
export function fixedDay(dayName, chosen) {
  const open = (slot) => ({ slot, ...NOT_PLANNED, name: "Nothing to make", uncovered: true, items: [], kcal: 0, protein: 0 });
  const meals = ["Breakfast", "Lunch", "Shake", "Dinner"].map((slot) => {
    if (slot === "Shake") { const items = [["whey", WHEY_SCOOPS]]; return { slot, name: "Whey shake", items, proteinAnchor: null, carbAnchor: null, standalone: true, ...macrosForItems(items) }; }
    const t = chosen[slot];
    if (!t) return open(slot);
    const items = [...(t.items || [])];
    return { slot, ...t, items, ...(t.home ? { kcal: t.kcal, protein: t.protein } : macrosForItems(items)) };
  }).map((m) => ({ ...m, kcal: Math.round(m.kcal || 0), protein: Math.round(m.protein || 0) }));
  const totals = meals.reduce((a, m) => ({ kcal: a.kcal + m.kcal, protein: a.protein + m.protein }), { kcal: 0, protein: 0 });
  return { day: dayName, meals, totals };
}

/** Rebuild one day with `tpl` in `slot`, rescaling the day's portions around it
 *  and leaving the other meals alone. Same mechanism the pin re-assertion uses,
 *  so a swapped-in meal is portioned exactly like a generated one. */
export function setMealOnDay(day, slot, tpl, targets) {
  const at = (s) => (slot === s ? tpl : day.meals.find((m) => m.slot === s));
  const { meals, totals } = buildDayMeals(at("Breakfast"), at("Lunch"), at("Snack"), at("Dinner"), targets, at("Dessert"));
  return { day: day.day, meals, totals: { kcal: Math.round(totals.kcal), protein: Math.round(totals.protein) } };
}

/** Bring a week back under the cap around a meal the user explicitly chose.
 *  `protect` entries ({day, slot}) are never swapped out, so his pick and his
 *  standing rules both survive while the rest of the week gives up the money.
 *  Only worth reaching for when portion trimming alone was not enough — it
 *  changes meals on OTHER days, which is surprising if it happens silently. */
export function rebalanceAfterSwap(week, targets, budgetCap, { protect = [], pins = [], blocked = {}, leftovers = {} } = {}) {
  const held = [...usablePins(pins, blocked), ...protect];
  const swapped = enforceBudget(week, targets, budgetCap, 20, held, blocked, leftovers);
  let out = trimToBudget(swapped, targets, budgetCap, { leftovers, floor: 100, passes: 30, hard: true });
  if (weekCost(out, leftovers) <= budgetCap) return out;
  out = trimToBudget(packAwareRebalance(out, targets, budgetCap, { held, blocked, leftovers }), targets, budgetCap, { leftovers, floor: 100, passes: 30, hard: true });
  if (weekCost(out, leftovers) <= budgetCap) return out;

  // enforceBudget only ever swaps in a template not already on the menu, to keep
  // the week varied. When the allowed set is small that runs out of room. Give up
  // variety one meal at a time, priciest first, and stop the moment it fits —
  // a slightly duller week that fits beats a better one that doesn't.
  const isHeld = (day, slot) => held.some((h) => h.day === day && h.slot === slot);
  const candidates = [];
  out.forEach((day, dayIdx) => day.meals.forEach((m) => {
    if (!["Breakfast", "Lunch", "Snack", "Dinner"].includes(m.slot)) return;
    if (isHeld(day.day, m.slot) || m.eatOut) return;
    candidates.push({ dayIdx, slot: m.slot, cost: templateCost(m.items) });
  }));
  candidates.sort((a, b) => b.cost - a.cost);

  for (const c of candidates) {
    const slotKey = c.slot.toLowerCase();
    // Prefer the cheapest meal NOT already on the menu in this slot. Always
    // reaching for the single cheapest converged the week onto one dish, which
    // is how a swap could occasionally leave 2 distinct dinners across 7 days.
    const onMenu = new Set(out.map((d) => d.meals.find((m) => m.slot === c.slot)?.id).filter(Boolean));
    const ok = (t) => fitsDay(out, c.dayIdx, c.slot, t);
    const tpl = cheapestTemplate(slotKey, blocked, onMenu, ok) || cheapestTemplate(slotKey, blocked, null, ok);
    if (tpl && !ok(tpl)) continue;
    if (!tpl || out[c.dayIdx].meals.find((m) => m.slot === c.slot)?.id === tpl.id) continue;
    const next = out.map((d, i) => (i !== c.dayIdx ? d : setMealOnDay(d, c.slot, tpl, targets)));
    out = trimToBudget(next, targets, budgetCap, { leftovers, floor: 100, passes: 30, hard: true });
    if (weekCost(out, leftovers) <= budgetCap) break;
  }
  return out;
}

/** A random sample of `n`, so a pool of 150 meals is not tried in full for every day and slot. */
function sampleOf(list, n) {
  if (list.length <= n) return list;
  const a = list.slice();
  for (let i = 0; i < n; i++) { const j = i + Math.floor(Math.random() * (a.length - i)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}

/** Random descent: try a pair of random meal changes at a time and keep any
 *  that make the real shop cheaper. Single swaps stall on whole packs (dropping
 *  one chicken meal saves nothing until the second pack is gone too), so this
 *  moves two slots at once. Variety and protein rules are checked every move. */
function randomDescent(week, targets, budgetCap, { held = [], blocked = {}, leftovers = {}, iters = 220 } = {}) {
  let out = week, cost = weekCost(out, leftovers);
  const isHeld = (day, slot) => held.some((h) => h.day === day && h.slot === slot);
  const slots = ["Lunch", "Dinner", "Lunch", "Dinner", "Breakfast", "Snack"];
  const pickMove = (w) => {
    const di = Math.floor(Math.random() * w.length);
    const slot = slots[Math.floor(Math.random() * slots.length)];
    const cur = w[di].meals.find((m) => m.slot === slot);
    if (!cur || cur.eatOut || isHeld(w[di].day, slot)) return null;
    const key = slot.toLowerCase();
    const pool = (templates[key] || []).filter((t) => !t.optional && t.id !== cur.id && !(blocked[key] || []).includes(t.id));
    if (!pool.length) return null;
    return { di, slot, tpl: pool[Math.floor(Math.random() * pool.length)] };
  };
  const goodWeek = (w) => ["Lunch", "Dinner"].every((slot) => {
    const ids = w.map((d) => d.meals.find((m) => m.slot === slot)).filter((m) => m && !m.eatOut).map((m) => m.id);
    const counts = {}; ids.forEach((id) => { counts[id] = (counts[id] || 0) + 1; });
    const byId = (id) => Object.values(templates).flat().find((t) => t.id === id);
    return new Set(ids).size >= 3 && Object.entries(counts).every(([id, c]) => c <= maxUses(byId(id) || {}));
  }) && Object.keys(proteinCounts(w)).length >= 3;
  for (let i = 0; i < iters && cost > budgetCap; i++) {
    let next = out, ok = true;
    for (let k = 0; k < 2 && ok; k++) {
      const mv = pickMove(next);
      if (!mv) { ok = k === 1; break; }
      if (!fitsDay(next, mv.di, mv.slot, mv.tpl)) { ok = false; break; }
      next = next.map((d, di) => (di === mv.di ? setMealOnDay(d, mv.slot, mv.tpl, targets) : d));
    }
    if (!ok || next === out || !goodWeek(next)) continue;
    const c = weekCost(next, leftovers);
    if (c < cost - 0.005) { out = next; cost = c; }
  }
  return out;
}

/** Swap meals by what they really save. enforceBudget ranks meals by price
 *  per gram, which stopped meaning much once packs are bought whole: dropping
 *  the "priciest" meal can save nothing if its chicken comes from a pack that's
 *  already bought. This tries each allowed swap against the real weekly cost
 *  and keeps the one that saves most, until the week fits. It's too slow to run
 *  on every candidate, so it's only reached for after the cheaper passes fail.
 *  Never drops lunch or dinner below 3 different meals, and never touches a
 *  held slot. */
function packAwareRebalance(week, targets, budgetCap, { held = [], blocked = {}, leftovers = {}, rounds = 10 } = {}) {
  let out = week;
  const isHeld = (day, slot) => held.some((h) => h.day === day && h.slot === slot);
  for (let r = 0; r < rounds; r++) {
    const now = weekCost(out, leftovers);
    if (now <= budgetCap) break;
    let best = null;
    out.forEach((day, di) => ["Breakfast", "Lunch", "Snack", "Dinner"].forEach((slot) => {
      if (isHeld(day.day, slot)) return;
      const key = slot.toLowerCase();
      const cur = day.meals.find((m) => m.slot === slot);
      if (cur?.eatOut) return;
      const counts = {};
      out.forEach((d) => { const id = d.meals.find((m) => m.slot === slot)?.id; if (id) counts[id] = (counts[id] || 0) + 1; });
      for (const tpl of sampleOf((templates[key] || []).filter((t) => !t.optional), 26)) {
        if (tpl.id === cur?.id || (blocked[key] || []).includes(tpl.id) || (counts[tpl.id] || 0) >= maxUses(tpl)) continue;
        if (!fitsDay(out, di, slot, tpl)) continue;
        const next = out.map((d, i) => (i !== di ? d : setMealOnDay(d, slot, tpl, targets)));
        if (slot === "Lunch" || slot === "Dinner") {
          // A meal out isn't a dinner he cooks, so it doesn't count toward variety.
          const distinct = new Set(next.map((d) => d.meals.find((m) => m.slot === slot)).filter((m) => m && !m.eatOut).map((m) => m.id)).size;
          if (distinct < 3) continue;
        }
        const c = weekCost(next, leftovers);
        if (c < now - 0.01 && (!best || c < best.cost)) best = { week: next, cost: c };
      }
    }));
    if (!best) break;
    out = best.week;
  }
  return out;
}

function enforceBudget(week, targets, budgetCap, maxSwaps = 20, pins = [], blocked = {}, leftovers = {}) {
  let current = week;
  for (let i = 0; i < maxSwaps; i++) {
    if (weekCost(current, leftovers) <= budgetCap) break;

    // Find the most expensive lunch/dinner in the week
    let worst = null;
    current.forEach((day, dayIdx) => {
      day.meals.forEach((meal) => {
        if (meal.slot !== "Lunch" && meal.slot !== "Dinner") return;
        if (meal.eatOut) return;
        // Never swap out a meal the user pinned via a standing rule.
        if (pins.some((p) => p.day === day.day && p.slot === meal.slot)) return;
        const cost = templateCost(meal.items);
        if (!worst || cost > worst.cost) worst = { dayIdx, cost, slot: meal.slot, currentId: meal.id };
      });
    });
    if (!worst) break;

    // Which templates are already used in this slot anywhere in the week?
    const slotKey = worst.slot.toLowerCase();
    const inUse = new Set(
      current.flatMap((d) => d.meals.filter((m) => m.slot === worst.slot).map((m) => m.id))
    );

    // Pick the cheapest template NOT already on the menu — preserves variety while cutting cost.
    const blockedHere = blocked[slotKey] || [];
    let best = null;
    templates[slotKey].filter((t) => !t.optional).forEach((tpl) => {
      if (tpl.id === worst.currentId || inUse.has(tpl.id) || blockedHere.includes(tpl.id)) return;
      if (!fitsDay(current, worst.dayIdx, worst.slot, tpl)) return;
      const c = templateCost(tpl.items);
      if (c < worst.cost && (!best || c < best.cost)) best = { tpl, cost: c };
    });

    // If every alternative is already used, fall back to the cheapest unused-in-that-slot
    // option even if it repeats once — but never let one template exceed 2 uses per week.
    if (!best) {
      const counts = {};
      current.forEach((d) => d.meals.filter((m) => m.slot === worst.slot).forEach((m) => { counts[m.id] = (counts[m.id] || 0) + 1; }));
      templates[slotKey].filter((t) => !t.optional).forEach((tpl) => {
        if (tpl.id === worst.currentId || blockedHere.includes(tpl.id)) return;
        if (!fitsDay(current, worst.dayIdx, worst.slot, tpl)) return;
        if ((counts[tpl.id] || 0) >= maxUses(tpl)) return; // never past a meal's weekly limit
        const c = templateCost(tpl.items);
        if (c < worst.cost && (!best || c < best.cost)) best = { tpl, cost: c };
      });
    }
    if (!best) break; // nothing cheaper available without wrecking variety

    const day = current[worst.dayIdx];
    const b = day.meals.find((m) => m.slot === "Breakfast");
    const l = worst.slot === "Lunch" ? best.tpl : day.meals.find((m) => m.slot === "Lunch");
    const sn = day.meals.find((m) => m.slot === "Snack");
    const d = worst.slot === "Dinner" ? best.tpl : day.meals.find((m) => m.slot === "Dinner");
    const rebuilt = buildDayMeals(b, l, sn, d, targets, day.meals.find((m) => m.slot === "Dessert"));
    current = current.map((dd, di) => (di === worst.dayIdx ? { day: dd.day, ...rebuilt } : dd));
  }
  return current;
}

/**
 * @param {{targetKcal:number, protein:number}} targets
 * @param {number} budgetCap - weekly grocery budget ceiling in £
 */
/** A dislike outranks a standing rule. "Burger every Friday" plus "no avocado"
 *  kept planting the avocado burger every single week: pins were applied, and
 *  then re-asserted after budget swaps, without ever consulting the block list.
 *  Invariant 3 is absolute, so a pin whose template is blocked is dropped. */
export function usablePins(pins = [], blocked = {}) {
  return pins.filter((p) => !(blocked[(p.slot || "").toLowerCase()] || []).includes(p.templateId));
}

/** Put the craved dish on the winning week and protect it while the rest of the
 *  week gives up the money. Applied once at the end rather than per candidate:
 *  per candidate it was both slow and unreliable, because whether the craving
 *  survived depended on which random candidate happened to score best. If even a
 *  rebalanced week can't afford it, the plain week is kept — budget still wins. */
function withCravings(week, targets, budgetCap, options = {}) {
  const placed = [];
  const wanted = ensureFavourites(week, targets, options, placed);
  if (!placed.length) return week;
  const leftovers = options.leftovers || {};
  const fitted = rebalanceAfterSwap(wanted, targets, budgetCap, {
    protect: placed, pins: options.pins || [], blocked: options.blocked || {}, leftovers,
  });
  return weekCost(fitted, leftovers) <= budgetCap ? fitted : week;
}

/** A craving that names a dish has to actually turn up. Scoring alone could not
 *  make that happen: the ingredient-sprawl penalty (+25 for every extra thing to
 *  buy) outweighs the favour reward (-30), so "I fancy tacos" reliably lost to a
 *  week built from ingredients already on the list. Place it once, explicitly,
 *  and let the trim that follows put the week back under budget. */
function ensureFavourites(week, targets, options = {}, placed = []) {
  const { favour = [], blocked = {}, pins = [] } = options;
  const named = favour.filter((f) => !String(f).startsWith("cuisine:"));
  if (!named.length) return week;

  let out = week;
  for (const id of named) {
    if (out.some((d) => d.meals.some((m) => m.id === id))) continue;   // already on the menu
    const slotKey = Object.keys(templates).find((sl) => templates[sl].some((t) => t.id === id));
    if (!slotKey || (blocked[slotKey] || []).includes(id)) continue;   // never override a dislike
    const tpl = templates[slotKey].find((t) => t.id === id);
    const slot = slotKey.charAt(0).toUpperCase() + slotKey.slice(1);
    // Don't displace a standing rule — those outrank a passing craving.
    const free = out.map((_, i) => i).filter((i) => !pins.some((p) => p.day === out[i].day && p.slot === slot)
      && !out[i].meals.find((m) => m.slot === slot)?.eatOut && fitsDay(out, i, slot, tpl));
    if (!free.length) continue;
    const at = free[Math.floor(Math.random() * free.length)];
    out = out.map((d, i) => (i !== at ? d : setMealOnDay(d, slot, tpl, targets)));
    placed.push({ day: out[at].day, slot });
  }
  return out;
}

export function generateCandidateWeek(targets, budgetCap = 65, options = {}) {
  // The week's day order comes from the anchor: a Tuesday shop gives Tue…Mon.
  const { favour = [], blocked = {}, leftovers = {}, days: dayOrder = DAY_NAMES } = options;
  const pins = usablePins(options.pins, blocked);
  const outSlots = options.out || [];
  const isOut = (day, slot) => outSlots.some((o) => o.day === day && o.slot === slot);
  const outMeal = (day, slot) => outSlots.find((o) => o.day === day && o.slot === slot)?.meal || EAT_OUT;
  const used = { breakfast: {}, lunch: {}, dinner: {}, snack: {}, dessert: {} };
  const expensiveCount = {};
  const proteinUsed = {};
  const flavoursUsed = new Set();
  const days = dayOrder;
  activeDays = days;

  // Fruit is once or twice a week. One fruit dessert on a random night for
  // the sweet craving; anything else with fruit shares what's left of the
  // weekly allowance.
  const dessertPool = templates.dessert.filter((x) => !(blocked.dessert || []).includes(x.id));
  const dessertTpl = dessertPool.length ? dessertPool[Math.floor(Math.random() * dessertPool.length)] : null;
  const dessertDay = Math.floor(Math.random() * days.length);
  let fruitUsed = dessertTpl ? 1 : 0;

  const pinnedTpl = (day, slot) => {
    const pin = pins.find((p) => p.day === day && p.slot === slot);
    if (!pin) return null;
    return (templates[slot.toLowerCase()] || []).find((x) => x.id === pin.templateId) || null;
  };

  // Standing rules are known before anything else is chosen, so their packs
  // go in the basket first: with burgers on Friday already bought, another
  // burger night that week only costs a bun's share.
  const basket = {};
  days.forEach((day) => ["Breakfast", "Lunch", "Snack", "Dinner"].forEach((slot) => {
    const tpl = pinnedTpl(day, slot);
    if (tpl) { addToBasket(basket, tpl); const k = slot.toLowerCase(); used[k][tpl.id] = (used[k][tpl.id] || 0) + 1; if (hasFruit(tpl)) fruitUsed++; }
  }));
  days.forEach((day) => ["Lunch", "Dinner"].forEach((slot) => { const tpl = pinnedTpl(day, slot); if (tpl && mainProtein(tpl)) proteinUsed[mainProtein(tpl)] = (proteinUsed[mainProtein(tpl)] || 0) + 1; }));

  // Breakfast has few meals, and fruit, freshness, eggs and "not twice in 3 days" all squeeze it, so a
  // greedy pick paints itself into a corner by day 5. Search the whole week of breakfasts at once.
  const bfPlan = (() => {
    const pool = templates.breakfast.filter((t) => !t.optional && !(blocked.breakfast || []).includes(t.id));
    const fixed = days.map((day) => (isOut(day, "Breakfast") ? "out" : pinnedTpl(day, "Breakfast")));
    let fruitLeft = FRUIT_PER_WEEK - fruitUsed, eggsLeft = 2;
    const seq = [];
    const gapOk = (di, id) => [...Array(REPEAT_DAYS * 2 + 1).keys()].every((k) => {
      const j = di - REPEAT_DAYS + k;
      if (j === di || j < 0 || j >= days.length) return true;
      const other = j < di ? seq[j] : fixed[j];
      return !(other && other !== "out" && other.id === id);
    });
    const go = (di) => {
      if (di === days.length) return true;
      if (fixed[di]) { seq[di] = fixed[di]; return go(di + 1); }
      const order = pool.map((t) => ({ t, r: Math.random() })).sort((a, b) => a.r - b.r).map((x) => x.t);
      for (const t of order) {
        if (lateOn(t, di) || !suits(t, days[di]) || !gapOk(di, t.id)) continue;
        const fr = hasFruit(t) ? 1 : 0, eg = eggsIn(t) > 0 ? 1 : 0;
        if (fr > fruitLeft || eg > eggsLeft) continue;
        fruitLeft -= fr; eggsLeft -= eg; seq[di] = t;
        if (go(di + 1)) return true;
        fruitLeft += fr; eggsLeft += eg; seq[di] = null;
      }
      return false;
    };
    return go(0) ? seq : null;
  })();
  const placed = [];   // every meal chosen so far: {di, slot, m}
  // The whole week of breakfasts is known up front, so lunches and dinners see every egg breakfast.
  // Pinned meals (a standing burger night) already take their flavour base.
  pins.forEach((p) => { const t = pinnedTpl(p.day, p.slot); if (t?.flavour && (p.slot === "Lunch" || p.slot === "Dinner")) flavoursUsed.add(t.flavour); });
  if (bfPlan) bfPlan.forEach((t, di) => { if (t && t !== "out") placed.push({ di, slot: "Breakfast", m: t }); });
  pins.forEach((p) => { const t = pinnedTpl(p.day, p.slot); if (t) placed.push({ di: days.indexOf(p.day), slot: p.slot, m: t }); });
  const rawWeek = days.map((day, dayIndex) => {
    const choose = (slot) => {
      const k = slot.toLowerCase();
      if (isOut(day, slot)) return outMeal(day, slot);
      if (pinnedTpl(day, slot)) return pinnedTpl(day, slot); // already counted above
      if (slot === "Breakfast" && bfPlan && bfPlan[dayIndex] && bfPlan[dayIndex] !== "out") {
        const tpl = bfPlan[dayIndex];
        used[k][tpl.id] = (used[k][tpl.id] || 0) + 1;
        if (hasFruit(tpl)) fruitUsed++;
        addToBasket(basket, tpl);
        tpl.items.forEach(([id]) => { if (WEEKLY_CAP[id]) expensiveCount[id] = (expensiveCount[id] || 0) + 1; });
        return tpl;
      }
      const lunchDinner = slot === "Lunch" || slot === "Dinner";
      const ok = (t) => !lateOn(t, dayIndex) && (!hasFruit(t) || fruitUsed < FRUIT_PER_WEEK)
        && !agreedBlocked(placed, dayIndex, slot, t)
        && !(lunchDinner && mainProtein(t) && (proteinUsed[mainProtein(t)] || 0) >= proteinMax(mainProtein(t)))
        && !(lunchDinner && PREMIUM.includes(mainProtein(t)) && PREMIUM.some((x) => x !== mainProtein(t) && proteinUsed[x]))
        && !(lunchDinner && t.flavour && !flavoursUsed.has(t.flavour) && flavoursUsed.size >= MAX_FLAVOURS);
      const premiumClash = (t) => lunchDinner && PREMIUM.includes(mainProtein(t)) && PREMIUM.some((x) => x !== mainProtein(t) && proteinUsed[x]);
      const flavourClash = (t) => lunchDinner && t.flavour && !flavoursUsed.has(t.flavour) && flavoursUsed.size >= MAX_FLAVOURS;
      const hard = (t) => !agreedBlocked(placed, dayIndex, slot, t) && !premiumClash(t) && !flavourClash(t)
        && !(lunchDinner && mainProtein(t) && (proteinUsed[mainProtein(t)] || 0) >= proteinMax(mainProtein(t)));
      const fresh = (t) => !lateOn(t, dayIndex) && (!hasFruit(t) || fruitUsed < FRUIT_PER_WEEK);
      const mid = (t) => hard(t) && fresh(t);
      // Food going off outranks the repeat rule: with a small breakfast pool a repeat is the lesser evil.
      const safe = (t) => fresh(t) && !premiumClash(t) && !flavourClash(t) && !agreedBlocked(placed, dayIndex, slot, t, true)
        && !(lunchDinner && mainProtein(t) && (proteinUsed[mainProtein(t)] || 0) >= proteinMax(mainProtein(t)));
      const tpl = pickNonRepeating(templates[k].filter((t) => !t.optional), used[k], expensiveCount, basket, blocked[k] || [], ok, dayIndex, hard, mid, safe);
      placed.push({ di: dayIndex, slot, m: tpl });
      used[k][tpl.id] = (used[k][tpl.id] || 0) + 1;
      if (hasFruit(tpl)) fruitUsed++;
      if (lunchDinner && mainProtein(tpl)) proteinUsed[mainProtein(tpl)] = (proteinUsed[mainProtein(tpl)] || 0) + 1;
      if (lunchDinner && tpl.flavour) flavoursUsed.add(tpl.flavour);
      addToBasket(basket, tpl);
      tpl.items.forEach(([id]) => { if (WEEKLY_CAP[id]) expensiveCount[id] = (expensiveCount[id] || 0) + 1; });
      return tpl;
    };
    const bb = choose("Breakfast");
    const ll = choose("Lunch");
    const ss = choose("Snack");
    const dd = choose("Dinner");
    const ds = dayIndex === dessertDay ? dessertTpl : null;
    if (ds) addToBasket(basket, ds);

    const { meals, totals } = buildDayMeals(bb, ll, ss, dd, targets, ds);
    return { day, meals, totals };
  });

  let planned = enforceBudget(rawWeek, targets, budgetCap, 20, pins, blocked, leftovers);
  // Swapping by price per gram misses what whole packs do, so if the week is
  // still over, swap by what each change really saves on the shop.
  if (weekCost(planned, leftovers) > budgetCap) planned = packAwareRebalance(planned, targets, budgetCap, { held: pins, blocked, leftovers, rounds: 14 });
  if (weekCost(planned, leftovers) > budgetCap) planned = randomDescent(planned, targets, budgetCap, { held: pins, blocked, leftovers });

  // Last resort: shave portions of the priciest *protein* items a little at a time.
  // Protein target has slack (we typically overshoot ~185g vs 170g), so small trims
  // stay on-target nutritionally while pulling the shop under budget.
  for (let pass = 0; pass < 8; pass++) {
    if (weekCost(planned, leftovers) <= budgetCap) break;
    planned = planned.map((day) => {
      const meals = day.meals.map((m) => {
        if (!m.proteinAnchor) return m;
        const items = m.items.map(([id, qty]) => {
          if (id !== m.proteinAnchor) return [id, qty];
          const ing = lookup(id);
          if (ing.unit === "each" || ing.unit === "scoop") return [id, qty];
          return [id, Math.max(140, INGREDIENT_MIN_G[id] ?? 0, Math.round((qty * 0.94) / 10) * 10)];
        });
        return { ...m, items, ...macrosForItems(items) };
      });
      const totals = meals.reduce((a, m) => ({ kcal: a.kcal + m.kcal, protein: a.protein + m.protein }), { kcal: 0, protein: 0 });
      return { day: day.day, meals, totals: { kcal: Math.round(totals.kcal), protein: Math.round(totals.protein) } };
    });
  }
  planned = topUp(planned, targets, budgetCap, leftovers);

  // If the top-up nudged us back over budget, trim protein anchors — cutting the
  // priciest proteins hardest, and only down to a floor that keeps protein on target.
  planned = trimToBudget(planned, targets, budgetCap, { leftovers });

  // Re-assert pins last, since budget swaps may have replaced them. This is the
  // final pass over the week, so anything it disturbs has to be settled here.
  if (pins.length) {
    planned = planned.map((day) => {
      // Only rebuild a slot that actually lost its pin. enforceBudget already
      // refuses to swap pinned slots, so this almost never fires — but rebuilding
      // unconditionally reset the day to full portions, which forced a hard trim
      // across the whole week. Varied weeks are pricier, so they were trimmed
      // hardest, scored worst on protein, and lost to monotonous ones: with a
      // standing rule every plan collapsed to 2 distinct dinners out of 7.
      const relevant = pins.filter((p) => p.day === day.day)
        .filter((p) => day.meals.find((m) => m.slot === p.slot)?.id !== p.templateId);
      if (!relevant.length) return day;

      let meals = day.meals;
      relevant.forEach((pin) => {
        const list = templates[pin.slot.toLowerCase()] || [];
        const tpl = list.find((x) => x.id === pin.templateId);
        if (!tpl) return;
        // Build the pinned meal with the same scaling the others got.
        const built = buildDayMeals(
          pin.slot === "Breakfast" ? tpl : meals.find((m) => m.slot === "Breakfast"),
          pin.slot === "Lunch" ? tpl : meals.find((m) => m.slot === "Lunch"),
          pin.slot === "Snack" ? tpl : meals.find((m) => m.slot === "Snack"),
          pin.slot === "Dinner" ? tpl : meals.find((m) => m.slot === "Dinner"),
          targets,
          pin.slot === "Dessert" ? tpl : meals.find((m) => m.slot === "Dessert")
        );
        meals = built.meals;
      });

      const totals = meals.reduce((a, m) => ({ kcal: a.kcal + m.kcal, protein: a.protein + m.protein }), { kcal: 0, protein: 0 });
      return { day: day.day, meals, totals: { kcal: Math.round(totals.kcal), protein: Math.round(totals.protein) } };
    });

    // Re-asserting a pin rebuilds that whole day at full portions, throwing away
    // the trim that had just brought the week under the cap — and nothing
    // re-checked afterwards. Trim again so the pin survives AND the shop fits.
    planned = trimToBudget(planned, targets, budgetCap, { leftovers });
  }

  return planned;
}


/**
 * Scores a candidate week: budget compliance first, then macro accuracy, then variety.
 * Lower is better.
 */
function scoreWeek(week, targets, budgetCap, favour = [], leftovers = {}, lastFish = null) {
  const cost = weekCost(week, leftovers);
  let score = 0;

  // Over budget is heavily penalised; under budget is fine.
  if (cost > budgetCap) score += (cost - budgetCap) * 200;

  week.forEach((d) => {
    const dt = dayTargets(targets, d.meals);
    // Calories come after budget, protein and variety, but they do steer: weight, goal and pins move this target.
    score += Math.abs(d.totals.kcal - dt.targetKcal) * 0.04;
    // Missing protein matters much more than slightly exceeding it.
    const pDiff = dt.protein - d.totals.protein;
    score += pDiff > 0 ? pDiff * 1.5 : Math.abs(pDiff) * 0.3;
  });

  // Penalise ingredient sprawl: every extra distinct ingredient is another thing
  // to buy, carry home and watch go off. Reusing a core set is the goal.
  const distinct = new Set();
  week.forEach((d) => d.meals.forEach((m) => (m.items || []).forEach(([id]) => { if (id !== "whey" && !isStaple(id)) distinct.add(id); })));
  score += Math.max(0, distinct.size - 20) * 25;

  // Reward variety at lunch and dinner. Breakfast is left alone: the same
  // granola bowl every morning is what he actually eats. Meals meant to recur
  // (burger night, max 4+) only cost variety past their second appearance.
  const byId = Object.fromEntries(Object.values(templates).flat().map((t) => [t.id, t]));
  ["Lunch", "Dinner"].forEach((slot) => {
    const counts = {};
    week.forEach((d) => d.meals.filter((m) => m.slot === slot).forEach((m) => { counts[m.id] = (counts[m.id] || 0) + 1; }));
    Object.entries(counts).forEach(([id, c]) => {
      const free = maxUses(byId[id] || {}) >= 4 ? 2 : 1;
      if (c > free) score += (c - free) * 8;
    });
  });

  // Protein variety: at least three different main proteins, none past three
  // meals, and chicken kept to one pack where it can be.
  const pc = proteinCounts(week);
  const kinds = Object.keys(pc).length;
  if (kinds < 3) score += (3 - kinds) * 200;
  if (kinds === 3) score += 8;
  score += ruleBreakTotal(week) * 20000;   // an agreed rule outranks any money saved: the cap step drops a meal instead
  // Salmon and prawns take turns: the one he had last week is the one to skip.
  const fishNow = pc.salmon ? "salmon" : pc.prawns ? "prawns" : null;
  if (fishNow && fishNow === lastFish) score += 30;
  Object.entries(pc).forEach(([p, n]) => { if (n > proteinMax(p)) score += (n - proteinMax(p)) * 200; });
  if ((pc.chicken_breast || 0) > CHICKEN_PREFER) score += ((pc.chicken_breast || 0) - CHICKEN_PREFER) * 25;

  // Reward meals the user has asked for (cravings / standing preferences)
  if (favour.length) {
    week.forEach((d) => d.meals.forEach((m) => {
      if (favour.includes(m.id)) score -= 30;
      if (m.cuisine && favour.includes(`cuisine:${m.cuisine}`)) score -= 20;
    }));
  }

  return score;
}

/**
 * Generates several candidate weeks and returns the best one.
 * Trying multiple candidates is far more reliable than trying to make a single
 * greedy pass satisfy budget + macros + variety simultaneously.
 * @param {{targetKcal:number, protein:number}} targets
 * @param {number} budgetCap weekly grocery budget in £
 * @param {number} attempts how many candidates to evaluate
 */
/**
 * Interpret standing rules and cravings into planner constraints.
 * Rules are free text, so we match loosely on meal names, cuisines and days.
 */
/** Substring match with the false friends removed: disliking peas must not
 *  block chickpeas, which contain the same letters. */
const FALSE_FRIENDS = { peas: ["chickpeas"], pea: ["chickpea", "peanut", "peach", "pear"] };
function hits(text, word) {
  let s = text;
  for (const f of FALSE_FRIENDS[word] || []) s = s.split(f).join("");
  return s.includes(word);
}

/** Templates that use any of these exact ingredient ids. Used by "Skip this shop": the item is
 *  off this week's list, so the meals that need it are not planned. */
export function excludeIngredients(ids = []) {
  if (!ids.length) return {};
  const blocked = {};
  Object.entries(templates).forEach(([slot, list]) => {
    blocked[slot] = list.filter((tpl) => tpl.items.some(([id]) => ids.includes(id))).map((tpl) => tpl.id);
  });
  blocked.simple = SIMPLE_MEALS.filter((tpl) => tpl.items.some(([id]) => ids.includes(id))).map((tpl) => tpl.id);
  return blocked;
}

/** Two blocked maps ({slot: [template ids]}) as one. */
export function mergeBlocked(a = {}, b = {}) {
  const out = {};
  for (const slot of new Set([...Object.keys(a), ...Object.keys(b)])) out[slot] = Array.from(new Set([...(a[slot] || []), ...(b[slot] || [])]));
  return out;
}

/** Templates that use any disliked ingredient are never selected. */
export function excludeDisliked(dislikes = []) {
  const bad = dislikes.map((d) => d.toLowerCase().trim()).filter(Boolean);
  if (!bad.length) return {};
  const blocked = {};
  Object.entries(templates).forEach(([slot, list]) => {
    blocked[slot] = list.filter((tpl) =>
      tpl.items.some(([id]) => bad.some((b) => hits(id, b.replace(/\s+/g, "_")) || b.includes(id)))
      || bad.some((b) => hits(tpl.name.toLowerCase(), b))
    ).map((tpl) => tpl.id);
  });
  blocked.simple = SIMPLE_MEALS.filter((tpl) => tpl.items.some(([id]) => bad.some((b) => hits(id, b.replace(/\s+/g, "_")) || b.includes(id))) || bad.some((b) => hits(tpl.name.toLowerCase(), b))).map((tpl) => tpl.id);
  return blocked;
}

export function interpretRules(rules = []) {
  const pins = [];      // { day, slot, templateId }
  const favour = [];    // cuisine or template ids to prefer
  const avoid = [];     // ingredient ids to avoid
  // What each rule asked for, so a craving can be retired when it actually
  // lands rather than every craving being wiped on any generation.
  const matched = [];

  const DAY_WORDS = { monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu", friday: "Fri", saturday: "Sat", sunday: "Sun" };
  const SLOT_WORDS = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" };
  const allTemplates = Object.entries(templates).flatMap(([slot, list]) => list.map((t) => ({ ...t, slot })));

  rules.forEach((r) => {
    const text = (r.text || "").toLowerCase();

    // Which meal is being referred to? Match on word STEMS so that "a burger"
    // matches "Homemade burgers & wedges", and "taco" matches "Beef mince tacos".
    const stem = (w) => w.replace(/(ies|es|s)$/, "");
    const textStems = text.split(/[^a-z]+/).filter((w) => w.length > 2).map(stem);

    let bestMatch = null, bestScore = 0;
    allTemplates.forEach((tpl) => {
      const words = tpl.name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2).map(stem);
      const hits = words.filter((w) => textStems.includes(w)).length;
      if (hits > bestScore) { bestScore = hits; bestMatch = tpl; }
    });
    const match = bestScore > 0 ? bestMatch : null;

    const day = Object.entries(DAY_WORDS).find(([k]) => text.includes(k))?.[1];
    const slot = Object.entries(SLOT_WORDS).find(([k]) => text.includes(k))?.[1]
      || (match ? match.slot.charAt(0).toUpperCase() + match.slot.slice(1) : null);

    if (match && day && slot) {
      // Two rules can name the same day and slot: "burger every Friday" and
      // "tacos on Friday". The fresh one-off wins that occurrence and the
      // standing rule resumes next week, once the craving has been retired —
      // the same precedence an explicit swap_meal already gets.
      const kind = r.kind || "standing";
      const at = pins.findIndex((p) => p.day === day && p.slot === slot);
      if (at < 0) pins.push({ day, slot, templateId: match.id, kind });
      else if (kind === "craving" && pins[at].kind !== "craving") pins[at] = { day, slot, templateId: match.id, kind };
    }
    else if (match) favour.push(match.id);

    // Cuisine preference
    const cuisines = [];
    ["mexican", "indian", "japanese", "chinese", "italian", "american", "middle_eastern", "british"].forEach((c) => {
      if (text.includes(c.replace("_", " ")) || text.includes(c)) { favour.push(`cuisine:${c}`); cuisines.push(c); }
    });

    matched.push({ id: r.id, kind: r.kind || "standing", text: r.text, templateId: match?.id || null, pinned: Boolean(match && day && slot), cuisines });
  });

  return { pins, favour, avoid, matched };
}

/** The cheapest week the rules allow: least expensive permitted template in every
 *  slot, pins honoured, then trimmed. It is the floor of what a week can cost, so
 *  it is the last resort when no candidate fitted — never used otherwise, because
 *  it is deliberately monotonous. */
function cheapestWeek(targets, budgetCap, options = {}) {
  const { blocked = {}, leftovers = {}, days: dayOrder = DAY_NAMES } = options;
  const pins = usablePins(options.pins, blocked);
  // No fruit at all here: it's the floor of what a week costs, and fruit is
  // optional. Each day takes the cheapest meal that's still fresh by then.
  const noFruit = (t) => !hasFruit(t);
  // Cheapest still has to be a week he'd eat: no lunch or dinner more than
  // twice, which leaves at least 3 different ones. Without this the floor
  // week was one dinner six nights running.
  const uses = {};
  const week = dayOrder.map((day, di) => {
    const fresh = (t) => noFruit(t) && !lateOn(t, di) && suits(t, day);
    const pick = Object.fromEntries(["breakfast", "lunch", "snack", "dinner"].map((sl) => {
      const limit = (t) => (uses[`${sl}:${t.id}`] || 0) < (sl === "lunch" || sl === "dinner" ? Math.min(2, maxUses(t)) : maxUses(t));
      const tpl = cheapestTemplate(sl, blocked, null, (t) => fresh(t) && limit(t)) || cheapestTemplate(sl, blocked, null, fresh);
      if (tpl) uses[`${sl}:${tpl.id}`] = (uses[`${sl}:${tpl.id}`] || 0) + 1;
      return [sl, tpl];
    }));
    const pinned = (slot) => {
      const pin = pins.find((p) => p.day === day && p.slot === slot);
      return pin ? (templates[slot.toLowerCase()] || []).find((x) => x.id === pin.templateId) || null : null;
    };
    const out = (slot) => { const o = (options.out || []).find((x) => x.day === day && x.slot === slot); return o ? (o.meal || EAT_OUT) : null; };
    const { meals, totals } = buildDayMeals(
      out("Breakfast") || pinned("Breakfast") || pick.breakfast,
      out("Lunch") || pinned("Lunch") || pick.lunch,
      pinned("Snack") || pick.snack,
      out("Dinner") || pinned("Dinner") || pick.dinner,
      targets,
      pinned("Dessert") || null
    );
    return { day, meals, totals };
  });

  return trimToBudget(week, targets, budgetCap, { leftovers, floor: 100, passes: 40 });
}

/** Which of those rules actually made it into the finished week. A craving is a
 *  one-off, so it's spent once it lands — but only then, and only that one.
 *  Wiping every craving on any generation meant asking for tacos and then
 *  building next week threw the request away unheard. */
export function appliedRules(week, matched = []) {
  const ids = new Set(week.flatMap((d) => d.meals.map((m) => m.id)));
  const cuisines = new Set(week.flatMap((d) => d.meals.map((m) => m.cuisine).filter(Boolean)));
  return matched.filter((m) =>
    (m.templateId && ids.has(m.templateId)) ||
    (m.cuisines?.length && m.cuisines.some((c) => cuisines.has(c)))
  );
}

/** The last word on the budget. Whatever the passes above produced, a plan that costs more than the cap
 *  does not leave this function. First swap for cheaper meals (same variety, dislike and shelf-life rules as
 *  every other swap), then, if swapping cannot fit, drop meals until it does. A dropped meal becomes an
 *  open slot, like eating out, so no later pass fills it and its ingredients leave the shop list. Pinned
 *  slots and breakfasts go last. Among equal savings the meal with the least protein goes first. */
export const DROPPED = { ...EAT_OUT, id: "dropped", name: "Dropped to stay in budget", dropped: true };

export function fitToCap(week, targets, budgetCap, { pins = [], blocked = {}, leftovers = {} } = {}) {
  if (!week || weekCost(week, leftovers) <= budgetCap) return week;
  const held = (day, slot) => pins.some((p) => p.day === day && p.slot === slot);
  let out = packAwareRebalance(week, targets, budgetCap, { held: pins, blocked, leftovers, rounds: 30 });
  out = trimToBudget(out, targets, budgetCap, { leftovers, floor: 100, passes: 20, hard: true });

  // Never drop a meal to hold the cap. Swap a cooked meal for the simple cheap one instead: the cheapest
  // meal in the slot that is fresh that day (an egg meal at lunch and dinner). Biggest saving first.
  const simpleFor = (w, di, slot) => {
    const k = slot.toLowerCase();
    const pool = (templates[k] || []).filter((t) => !t.optional && !(blocked[k] || []).includes(t.id) && !lateOn(t, di) && suits(t, w[di].day));
    const eggs = pool.filter((t) => t.proteinAnchor === "eggs");
    const from = (slot === "Lunch" || slot === "Dinner") && eggs.length ? eggs : pool;
    return [...from].sort((a, b) => templateCost(a.items) - templateCost(b.items))[0] || null;
  };
  for (let n = 0; n < 24 && weekCost(out, leftovers) > budgetCap; n++) {
    const now = weekCost(out, leftovers);
    let best = null;
    out.forEach((day, di) => ["Lunch", "Dinner", "Snack", "Breakfast"].forEach((slot) => {
      const cur = day.meals.find((m) => m.slot === slot);
      if (!cur || cur.eatOut || held(day.day, slot)) return;
      const tpl = simpleFor(out, di, slot);
      if (!tpl || tpl.id === cur.id) return;
      const next = out.map((d, i) => (i === di ? setMealOnDay(d, slot, tpl, targets) : d));
      const saving = now - weekCost(next, leftovers);
      if (saving > 0.01 && (!best || saving > best.saving)) best = { next, saving };
    }));
    if (!best) break;
    out = best.next;
  }
  return out;
}

/** Re-check a saved plan against today's prices. Offers end, so a plan saved under an offer can cost more
 *  when it is opened later. `steady` costs it the way the till is measured (every shop after the first). */
/** Last safety net: nothing leaves the planner past its date. The budget passes can still leave a meal
 *  on a day it has gone off (peri-peri eggs on sourdough on day 6, about 1 first shop in 30). Each such
 *  meal, unless he pinned it, is swapped for the cheapest meal in the slot that is fresh that day and
 *  breaks no agreed rule; the week is then trimmed back under the cap. */
function replaceLate(week, targets, budgetCap, { pins = [], blocked = {}, leftovers = {} } = {}) {
  let out = week;
  week.forEach((day, di) => day.meals.forEach((m) => {
    if (m.eatOut || m.dropped || !lateOn(m, di) || pins.some((p) => p.day === day.day && p.slot === m.slot)) return;
    const k = m.slot.toLowerCase();
    const cur = out[di].meals.find((x) => x.slot === m.slot);
    const pool = (templates[k] || []).filter((t) => !t.optional && t.id !== cur.id && !(blocked[k] || []).includes(t.id) && fitsDay(out, di, m.slot, t));
    const tpl = [...pool].sort((a, b) => templateCost(a.items) - templateCost(b.items))[0];
    if (tpl) out = out.map((d, i) => (i === di ? setMealOnDay(d, m.slot, tpl, targets) : d));
  }));
  return out === week ? week : trimToBudget(out, targets, budgetCap, { leftovers, floor: 100, passes: 30, hard: true });
}

/** Portion nudges. When a day is still short of the protein target after every other pass (home packet days
 *  count their packets' protein), the planner may add one egg to an egg meal, or up to 50 g to a chicken or mince
 *  meal. A nudge is kept only if the shop still buys the same number of packs of that item and the week stays
 *  under the cap, so it only ever uses food that is already bought. Whey is already in every day at 1.5 scoops. */
export const NUDGE = { eggs: 1, chicken_breast: 50, beef_mince_5: 50 };
const NUDGE_MAX = { eggs: 4, chicken_breast: 325, beef_mince_5: 250 };   // the fixed portions the checks hold meat to
function nudgeProtein(week, targets, budgetCap, leftovers, homeByDay = {}) {
  const buy = (w, id) => buildGroceryList(w, leftovers).items.find((x) => x.id === id)?.buyGrams ?? 0;
  const eggsTotal = (w) => w.reduce((n, d) => n + d.meals.reduce((a, m) => a + eggsIn(m), 0), 0);
  let out = week;
  for (let di = 0; di < out.length; di++) {
    for (let round = 0; round < 6; round++) {
      const day = out[di];
      const dt = dayTargets(targets, day.meals);
      const have = (day.totals?.protein || 0) + (homeByDay[day.day] || 0);
      if (have >= dt.protein || have >= targets.protein) break;
      let done = false;
      for (const id of ["eggs", "chicken_breast", "beef_mince_5"]) {
        for (const m of day.meals) {
          if (done) break;
          if (m.eatOut || m.dropped || !["Breakfast", "Lunch", "Dinner"].includes(m.slot)) continue;
          const row = (m.items || []).find(([x]) => x === id);
          if (!row || row[1] + NUDGE[id] > NUDGE_MAX[id]) continue;
          if (id === "eggs" && eggsTotal(out) + 1 > EGGS_MAX) continue;
          const items = m.items.map(([x, q]) => (x === id ? [x, q + NUDGE[id]] : [x, q]));
          const meals = day.meals.map((y) => (y === m ? { ...m, items, ...macrosForItems(items) } : y));
          const totals = meals.reduce((a, y) => ({ kcal: a.kcal + y.kcal, protein: a.protein + y.protein }), { kcal: 0, protein: 0 });
          const next = out.map((d, i) => (i === di ? { ...d, meals, totals: { kcal: Math.round(totals.kcal), protein: Math.round(totals.protein) } } : d));
          if (weekCost(next, leftovers) > budgetCap || buy(next, id) !== buy(out, id)) continue;
          out = next; done = true;
        }
        if (done) break;
      }
      if (!done) break;
    }
  }
  return out;
}

export function refitPlan(week, targets, budgetCap, options = {}) {
  const run = () => fitToCap(week, targets, budgetCap, { pins: usablePins(options.pins, options.blocked), blocked: options.blocked || {}, leftovers: options.leftovers || {} });
  if (!options.steady) return run();
  costMode.till = true;
  try { return run(); } finally { costMode.till = false; }
}

export function weeklyOverCap(week, budgetCap, options = {}) {
  const go = () => weekCost(week, options.leftovers || {}) > budgetCap + 0.0001;
  if (!options.steady) return go();
  costMode.till = true;
  try { return go(); } finally { costMode.till = false; }
}

export function generateWeek(targets, budgetCap = 65, attempts = 60, options = {}) {
  if (!options.settings) return generateWeekWith(targets, budgetCap, attempts, options);
  const prev = setPlannerSettings(options.settings);
  try { return generateWeekWith(targets, budgetCap, attempts, options); } finally { Object.assign(cfg, prev); }
}

function generateWeekWith(targets, budgetCap = 65, attempts = 60, options = {}) {
  try { return generateWeekCore(targets, budgetCap, attempts, options); } finally { activeCooked = 14; }
}

function generateWeekCore(targets, budgetCap = 65, attempts = 60, options = {}) {
  // A finished week must obey the agreed rules. If a run still breaks one, run again (up to 3 times)
  // and keep the cleanest.
  const pins = usablePins(options.pins, options.blocked);
  const once = () => generateWeekInner(targets, budgetCap, attempts, options);
  if (!options.legacy) {   // built in one pass: nothing to retry
    if (!options.steady) return once();
    costMode.till = true;   // later shops are priced at the till, whole packs, minus what the pantry holds
    try { return once(); } finally { costMode.till = false; }
  }
  const best = () => {
    let out = null, breaks = Infinity;
    for (let r = 0; r < 3; r++) {
      const w = once();
      const n = w ? ruleBreakTotal(w, pins) : Infinity;
      if (n < breaks) { out = w; breaks = n; }
      if (breaks === 0) break;
    }
    return out;
  };
  if (!options.steady) return best();
  costMode.till = true;
  try { return best(); } finally { costMode.till = false; }
}

/** The week's two burger dinners: two different meals on days at least two apart (three if the
 *  sweet-potato one cannot be early enough), in dinner slots that are still free. Anything the user
 *  already pinned counts towards the two. */
function burgerPins(options) {
  const days = options.days || DAY_NAMES, blocked = options.blocked || {};
  const burgerTpl = (id) => templates.dinner.find((t) => t.id === id);
  const taken = (options.pins || []).filter((p) => hasBurger(templates[p.slot.toLowerCase()]?.find((t) => t.id === p.templateId)));
  const need = BURGERS_MAX - taken.length;
  if (need <= 0) return [];
  const busy = (di, slot) => (options.out || []).some((o) => o.day === days[di] && o.slot === slot) || (options.pins || []).some((p) => p.day === days[di] && p.slot === slot);
  const burgerDays = taken.map((p) => days.indexOf(p.day));
  const wedges = burgerTpl("burgers_wedges"), greens = burgerTpl("burger_greens");
  const usable = (t, di) => t && !(blocked.dinner || []).includes(t.id) && !lateOn(t, di) && suits(t, days[di]);
  const free = days.map((_, di) => di).filter((di) => !busy(di, "Dinner") && burgerDays.every((b) => Math.abs(b - di) > 1));
  const pairs = [];
  if (need === 1) free.forEach((a) => pairs.push([a]));
  else free.forEach((a) => free.forEach((b) => { if (b - a >= 2) pairs.push([a, b]); }));
  const shuffled = pairs.map((p) => ({ p, r: Math.random() })).sort((x, y) => x.r - y.r).map((x) => x.p);
  const span = cfg.repeatDays - 1;
  for (const pair of shuffled) {
    const ids = taken.map((p) => p.templateId), chosen = [];
    // two different burger meals if possible; the same one twice only when the days are far enough apart
    const ok = pair.every((di, k) => {
      const opts = [wedges, greens].filter((t) => usable(t, di)
        && !(k > 0 && chosen[k - 1] === t.id && di - pair[k - 1] <= span)
        && !taken.some((p) => p.templateId === t.id && Math.abs(days.indexOf(p.day) - di) <= span));
      if (!opts.length) return false;
      const pick = opts.find((t) => !ids.includes(t.id)) || opts[0];
      ids.push(pick.id); chosen.push(pick.id); return true;
    });
    if (ok) return pair.map((di, k) => ({ day: days[di], slot: "Dinner", templateId: chosen[k], kind: "burger" }));
  }
  return [];
}

/** One "once in a while" meal (gnocchi, gochujang...) when `options.settings.rareDue` says it is time:
 *  at most once every 2-3 weeks, so the caller decides when and this plants it in a free dinner. */
function rarePins(options) {
  const st = options.settings || {};
  if (!st.rareDue || !(st.onceInAWhile || []).length) return [];
  const days = options.days || DAY_NAMES, blocked = options.blocked || {};
  const rare = (t) => t.items.some(([id]) => st.onceInAWhile.includes(id));
  const busy = (di) => (options.out || []).some((o) => o.day === days[di] && o.slot === "Dinner") || (options.pins || []).some((p) => p.day === days[di] && p.slot === "Dinner");
  const pool = templates.dinner.filter((t) => rare(t) && !(blocked.dinner || []).includes(t.id));
  const shuffled = pool.map((t) => ({ t, r: Math.random() })).sort((a, b) => a.r - b.r).map((x) => x.t);
  for (const t of shuffled) {
    const free = days.map((_, di) => di).filter((di) => !busy(di) && !lateOn(t, di) && suits(t, days[di]));
    if (free.length) return [{ day: days[free[Math.floor(Math.random() * free.length)]], slot: "Dinner", templateId: t.id, kind: "rare" }];
  }
  return [];
}
/** Which of the "once in a while" ingredients a finished week uses. */
export const rareUsedIn = (week, list = []) => list.filter((id) => week.some((d) => d.meals.some((m) => (m.items || []).some(([x]) => x === id))));


// ---- The constructive planner -------------------------------------------------------------------
// The week has a fixed shape, so it is built, not searched: burgers (pinned) and home packets first, then a
// protein for every other lunch and dinner (chicken, mince, salmon, prawns, an egg meal, then more chicken and
// mince when packets are fewer), perishables onto the earliest days, then a meal for each slot chosen greedily
// by what it adds to the shop. The shop is priced as the plan grows, so there is nothing to retry. A slot with
// no valid meal gets the cheapest simple one; nothing is ever dropped.
/** Quick meals made from what is lying around: what a slot gets when nothing else fits, and what an over-budget
 *  week swaps a cooked meal for. */
export const SIMPLE_MEALS = [
  { id: "simple_egg_rice", name: "Egg fried rice", items: [["eggs", 2], ["rice", 250], ["soy_sauce", 10]], time: 10, simple: true },
  { id: "simple_eggs_toast", name: "Eggs on toast", items: [["eggs", 3], ["sourdough", 2]], time: 6, simple: true },
  { id: "simple_pasta", name: "Pasta with what's left", items: [["pasta", 150], ["pasta_sauce", 150], ["spinach", 80]], time: 12, simple: true },
  { id: "simple_noodles", name: "Plain wok noodles with soy", items: [["wok_noodles", 1], ["edamame", 100], ["broccoli", 100], ["soy_sauce", 15], ["sesame_oil_g", 3]], time: 6, simple: true },
];
SIMPLE_MEALS.forEach((x) => { mainSlotOf[x.id] = "dinner"; });   // the shortest-cook setting applies to these too
const PROTEIN_ORDER = ["chicken_breast", "beef_mince_5", "salmon", "prawns", "chicken_breast", "beef_mince_5", "eggs", "chicken_breast", "beef_mince_5", "eggs", "chicken_breast", "beef_mince_5"];
const PROTEIN_LIMIT = { chicken_breast: 4, beef_mince_5: 4, salmon: 1, prawns: 1, eggs: 2 };
/** Till ceiling the first shop aims for, and the most it may reach. */
export const FIRST_SHOP_AIM = 90, FIRST_SHOP_HARD = 95;

function buildWeek(targets, budgetCap, options) {
  const { blocked = {}, leftovers = {}, days = DAY_NAMES } = options;
  const pins = usablePins(options.pins, blocked);
  const outSlots = options.out || [];
  const isOut = (day, slot) => outSlots.some((o) => o.day === day && o.slot === slot);
  const outMeal = (day, slot) => outSlots.find((o) => o.day === day && o.slot === slot)?.meal || EAT_OUT;
  activeDays = days;
  const rnd = () => Math.random();
  const pinFor = (day, slot) => { const pin = pins.find((x) => x.day === day && x.slot === slot); return pin ? (templates[slot.toLowerCase()] || []).find((t) => t.id === pin.templateId) || null : null; };
  const pool = (slot) => templates[slot.toLowerCase()].filter((t) => !t.optional && !(blocked[slot.toLowerCase()] || []).includes(t.id));
  const simples = SIMPLE_MEALS.filter((t) => !(blocked.simple || []).includes(t.id));
  const swapPool = (slot) => (slot === "Lunch" || slot === "Dinner" ? pool(slot).concat(simples) : pool(slot));
  const first = options.firstShopAim ? budgetCap / options.firstShopAim : 0;
  const costOf = (list) => {
    const wk = days.map((day, di) => ({ day, meals: list.filter((x) => x.di === di).map((x) => ({ slot: x.slot, items: x.m.items || [] })) }));
    const weekly = weeklyCostOf(wk, leftovers, [], costMode.till);
    return first ? Math.max(weekly, weeklyCostOf(wk, leftovers, [], true) * first) : weekly;
  };

  const placed = [];   // {di, slot, m}
  let fruitUsed = 0;
  const flavours = new Set();
  const proteinUsed = {};
  const take = (di, slot, m) => {
    placed.push({ di, slot, m });
    if (hasFruit(m)) fruitUsed++;
    if ((slot === "Lunch" || slot === "Dinner")) {
      if (m.flavour) flavours.add(m.flavour);
      const p = mainProtein(m); if (p) proteinUsed[p] = (proteinUsed[p] || 0) + 1;
    }
  };

  // Dessert: one fruit dessert on one night.
  const dessertPool = templates.dessert.filter((x) => !(blocked.dessert || []).includes(x.id));
  const dessertTpl0 = dessertPool.length ? dessertPool[Math.floor(rnd() * dessertPool.length)] : null;
  const dessertDay = Math.floor(rnd() * days.length);
  if (dessertTpl0) fruitUsed++;

  // 1. Pins (burgers, the rare meal) and home/out slots are fixed.
  days.forEach((day, di) => ["Breakfast", "Lunch", "Dinner"].forEach((slot) => { const t = pinFor(day, slot); if (t && !isOut(day, slot)) take(di, slot, t); }));

  // 2. The protein for each open lunch and dinner.
  const open = [];
  days.forEach((day, di) => ["Lunch", "Dinner"].forEach((slot) => { if (!isOut(day, slot) && !pinFor(day, slot)) open.push({ di, slot }); }));
  const have = (p) => pool("Lunch").concat(pool("Dinner")).some((t) => mainProtein(t) === p);
  const left = { ...PROTEIN_LIMIT };
  Object.entries(proteinUsed).forEach(([p, n]) => { if (left[p] !== undefined) left[p] = Math.max(0, left[p] - n); });
  const demand = [];
  const seq = PROTEIN_ORDER.slice();
  while (demand.length < open.length && seq.length) {
    const p = seq.shift();
    if (!have(p) || !left[p]) continue;
    left[p]--; demand.push(p);
  }
  while (demand.length < open.length) demand.push("eggs");   // the simple meal fills anything left

  // Most perishable first: the latest day a protein can still be cooked, over all its meals.
  const latest = (p) => { let last = -1; days.forEach((_, di) => { if (["Lunch", "Dinner"].some((sl) => pool(sl).some((t) => mainProtein(t) === p && !lateOn(t, di)))) last = di; }); return last < 0 ? days.length : last; };
  const order = demand.map((p, i) => ({ p, i })).sort((a, b) => latest(a.p) - latest(b.p) || a.i - b.i);
  const assigned = new Map();   // "di|slot" -> protein
  const dayHas = (di, p) => ["Lunch", "Dinner"].some((sl) => assigned.get(di + "|" + sl) === p || placed.some((x) => x.di === di && x.slot === sl && mainProtein(x.m) === p));
  const nearHas = (di, p) => [di - 1, di + 1].some((j) => ["Lunch", "Dinner"].some((sl) => assigned.get(j + "|" + sl) === p || placed.some((x) => x.di === j && x.slot === sl && mainProtein(x.m) === p)));
  order.forEach(({ p }) => {
    const perishable = latest(p) < days.length - 1;
    let bestSlot = null, bestScore = Infinity;
    open.forEach((sl) => {
      if (assigned.has(sl.di + "|" + sl.slot)) return;
      const cands = pool(sl.slot).filter((t) => mainProtein(t) === p && !lateOn(t, sl.di) && suits(t, days[sl.di]));
      if (!cands.length) return;
      const score = (perishable ? sl.di * 3 : 0) + (dayHas(sl.di, p) ? 30 : 0) + (nearHas(sl.di, p) ? 6 : 0) + rnd() * 2 + (p === "eggs" && sl.slot === "Dinner" ? 1 : 0);
      if (score < bestScore) { bestScore = score; bestSlot = sl; }
    });
    if (!bestSlot) bestSlot = open.find((sl) => !assigned.has(sl.di + "|" + sl.slot));
    if (bestSlot) assigned.set(bestSlot.di + "|" + bestSlot.slot, p);
  });

  // 3. Breakfasts: a short search over the whole week (small pool, many rules), cheapest first.
  const eggMealsPlanned = placed.filter((x) => eggsIn(x.m) > 0).length + [...assigned.values()].filter((p) => p === "eggs").length;
  const bfPool = pool("Breakfast");
  const bfFixed = days.map((day) => (isOut(day, "Breakfast") ? "out" : pinFor(day, "Breakfast")));
  let bfFruit = Math.max(0, FRUIT_PER_WEEK - fruitUsed), bfEggs = Math.max(0, Math.min(1, EGG_MEALS_MAX - eggMealsPlanned));   // one egg breakfast at most: the other egg meals are kept for cheap swaps
  const bfSeq = [];
  const gapOk = (di, id) => [-2, -1, 1, 2].every((k) => { const o = bfSeq[di + k] ?? bfFixed[di + k]; return !(o && o !== "out" && o.id === id); });
  const bfGo = (di) => {
    if (di === days.length) return true;
    if (bfFixed[di]) { bfSeq[di] = bfFixed[di]; return bfGo(di + 1); }
    const order2 = bfPool.map((t) => ({ t, r: templateCost(t.items) * (0.6 + rnd() * 0.8) })).sort((a, b) => a.r - b.r).map((x) => x.t);
    for (const t of order2) {
      if (lateOn(t, di) || !suits(t, days[di]) || !gapOk(di, t.id)) continue;
      const fr = hasFruit(t) ? 1 : 0, eg = eggsIn(t) > 0 ? 1 : 0;
      if (fr > bfFruit || eg > bfEggs) continue;
      bfFruit -= fr; bfEggs -= eg; bfSeq[di] = t;
      if (bfGo(di + 1)) return true;
      bfFruit += fr; bfEggs += eg; bfSeq[di] = null;
    }
    return false;
  };
  let bfOk = bfGo(0);
  // Too tight with a fruit dessert in the week: let the breakfasts have its fruit instead.
  let dessertTpl = dessertTpl0;
  if (!bfOk && dessertTpl) { dessertTpl = null; fruitUsed--; bfFruit += 1; bfOk = bfGo(0); }
  if (!bfOk) { bfEggs = Math.max(0, Math.min(2, EGG_MEALS_MAX - eggMealsPlanned)); bfOk = bfGo(0); }
  days.forEach((_, di) => {
    const t = bfFixed[di] === "out" ? null : (bfOk ? bfSeq[di] : (bfFixed[di] || bfPool.filter((x) => !lateOn(x, di))[0] || bfPool[0]));
    if (t && !(bfFixed[di] && bfFixed[di] !== "out")) take(di, "Breakfast", t);
  });

  // 4. Lunches and dinners, in day order. Each is the valid meal of its protein that adds least to the shop.
  const lunchDinnerOk = (t, di, slot, ignoreFlavour) => !lateOn(t, di) && suits(t, days[di]) && (!mainProtein(t) || (proteinUsed[mainProtein(t)] || 0) < proteinMax(mainProtein(t))) && (!hasFruit(t) || fruitUsed < FRUIT_PER_WEEK)
    && !agreedBlocked(placed, di, slot, t) && (ignoreFlavour || !t.flavour || flavours.has(t.flavour) || flavours.size < MAX_FLAVOURS);
  const costNow = () => costOf(placed);
  open.forEach(({ di, slot }) => {
    const p = assigned.get(di + "|" + slot) || "eggs";
    const base = costNow();
    // A light pull towards this slot's share of the day's calories, so a lower or higher target (goal, weight,
    // training days, pinned calories) picks lighter or heavier meals when the price is close.
    const slotGoal = (OUT_SHARE[slot]?.kcal ?? 0.3) * targets.targetKcal;
    const score = (t) => costOf(placed.concat([{ di, slot, m: t }])) - base + rnd() * 0.15 + (flavours.size && t.flavour && flavours.has(t.flavour) ? -0.1 : 0)
      + Math.abs((t.kcal ?? macrosForItems(t.items).kcal) - slotGoal) * KCAL_PULL;
    const pickFrom = (list) => list.length ? list.map((t) => ({ t, s: score(t) })).sort((a, b) => a.s - b.s)[0].t : null;
    const all = pool(slot);
    let pick = pickFrom(all.filter((t) => mainProtein(t) === p && lunchDinnerOk(t, di, slot)));
    // No valid meal of that protein: the simple meal, then anything valid, then the cheapest ignoring the flavour limit.
    if (!pick) pick = pickFrom(all.filter((t) => t.proteinAnchor === "eggs" && lunchDinnerOk(t, di, slot)));
    if (!pick) pick = pickFrom(all.filter((t) => lunchDinnerOk(t, di, slot)));
    if (!pick) pick = pickFrom(simples.filter((t) => lunchDinnerOk(t, di, slot)));
    if (!pick) pick = pickFrom(simples.filter((t) => lunchDinnerOk(t, di, slot, true)));
    if (!pick) pick = pickFrom(all.filter((t) => lunchDinnerOk(t, di, slot, true)));
    if (!pick) pick = all.filter((t) => !lateOn(t, di)).sort((a, b) => templateCost(a.items) - templateCost(b.items))[0] || all[0];
    take(di, slot, pick);
  });

  // 5. Snack and dessert, then the days.
  const snackPool = templates.snack.filter((t) => !t.optional && !(blocked.snack || []).includes(t.id));
  const snack = snackPool[0] || templates.snack[0];
  const rawWeek = days.map((day, di) => {
    const at = (slot) => (isOut(day, slot) ? outMeal(day, slot) : placed.find((x) => x.di === di && x.slot === slot)?.m);
    const ds = di === dessertDay ? dessertTpl : null;
    const { meals, totals } = buildDayMeals(at("Breakfast"), at("Lunch"), snack, at("Dinner"), targets, ds);
    return { day, meals, totals };
  });

  // 6. Over the cap, or over the first shop's till: swap single meals for the cheapest valid one, biggest saving
  // first, until it fits. Pinned and eaten-out slots stay.
  let week = rawWeek;
  const objective = (w) => costOf(w.flatMap((d, di) => d.meals.filter((m) => (m.items || []).length).map((m) => ({ di, slot: m.slot, m }))));
  const hardCeiling = options.firstShopAim ? budgetCap * FIRST_SHOP_HARD / options.firstShopAim : budgetCap;
  const listOf = (w) => w.flatMap((d, di) => d.meals.filter((m) => (m.items || []).length).map((m) => ({ di, slot: m.slot, m })));
  let topK = 3, droppedDessert = false;
  for (let n = 0; n < 24 && objective(week) > Math.min(budgetCap, hardCeiling) + 0.0001; n++) {
    const now = objective(week);
    const base = listOf(week);
    const pcount = proteinCounts(week);
    let best = null;
    week.forEach((d, di) => ["Breakfast", "Lunch", "Dinner"].forEach((slot) => {
      const cur = d.meals.find((m) => m.slot === slot);
      if (!cur || cur.eatOut || pinFor(d.day, slot)) return;
      const others = base.filter((x) => !(x.di === di && x.slot === slot));
      // Every valid meal for the slot, priced by what it does to the shop. The three that save most are built properly.
      const cands = swapPool(slot).filter((t) => t.id !== cur.id && !lateOn(t, di) && suits(t, d.day) && !agreedBlocked(others, di, slot, t, false)
        && !(slot !== "Breakfast" && mainProtein(t) && mainProtein(t) !== mainProtein(cur) && (pcount[mainProtein(t)] || 0) + 1 > proteinMax(mainProtein(t)))
        && !(slot !== "Breakfast" && t.flavour && !flavoursInWeek(week, di, slot).has(t.flavour) && flavoursInWeek(week, di, slot).size >= MAX_FLAVOURS)
        && !(hasFruit(t) && fruitCount(week) - (hasFruit(cur) ? 1 : 0) >= FRUIT_PER_WEEK))
        .sort((a, b) => templateCost(a.items) - templateCost(b.items)).slice(0, topK * 6)   // the cheapest by price per ingredient first
        .map((t) => ({ t, v: costOf(others.concat([{ di, slot, m: t }])) }))
        .sort((a, b) => a.v - b.v).slice(0, topK);
      for (const { t } of cands) {
        const next = week.map((x, i) => (i === di ? setMealOnDay(x, slot, t, targets) : x));
        const saving = now - objective(next);
        if (saving > 0.01 && (!best || saving > best.saving)) best = { next, saving };
      }
    }));
    if (!best && !droppedDessert && week.some((d) => d.meals.some((m) => m.slot === "Dessert"))) {   // the fruit dessert is not a meal: it goes before anything else gives
      droppedDessert = true;
      week = week.map((d) => (d.meals.some((m) => m.slot === "Dessert") ? { day: d.day, ...(() => { const { meals, totals } = buildDayMeals(d.meals.find((m) => m.slot === "Breakfast"), d.meals.find((m) => m.slot === "Lunch"), d.meals.find((m) => m.slot === "Snack"), d.meals.find((m) => m.slot === "Dinner"), targets, null); return { meals, totals: { kcal: Math.round(totals.kcal), protein: Math.round(totals.protein) } }; })() } : d));
      continue;
    }
    if (!best) { if (topK >= 40) break; topK = topK < 12 ? 12 : 40; continue; }   // nothing among the three best builds saved money: look wider before stopping
    week = best.next;
  }
  if (weeklyCostOf(week, leftovers, [], costMode.till) > budgetCap + 0.0001) week = trimToBudget(week, targets, budgetCap, { leftovers, floor: 100, passes: 20, hard: true });
  return week;
}

function generateWeekInner(targets, budgetCap = 65, attempts = 60, options = {}) {
  // Eating out beats a standing rule for that slot: he isn't home to cook it.
  // Only slots that exist on the plan's days count.
  // Slots he does not plan are left open for the whole week, the way a meal out is.
  const notPlanned = ["Breakfast", "Lunch", "Dinner"].filter((sl) => options.settings?.slots?.[sl] === false);
  if (notPlanned.length) options = { ...options, out: [...(options.out || []), ...(options.days || DAY_NAMES).flatMap((day) => notPlanned.map((slot) => ({ day, slot, meal: NOT_PLANNED })))] };
  if (options.home) {
    const busy = options.out || [];
    options = { ...options, out: [...busy, ...planHomeMeals(options.home, options.days || DAY_NAMES, busy)] };
  }
  if (options.out?.length) {
    const days = options.days || DAY_NAMES;
    const out = options.out.filter((o) => days.includes(o.day) && ["Breakfast", "Lunch", "Dinner"].includes(o.slot));
    options = { ...options, out, pins: (options.pins || []).filter((p) => !out.some((o) => o.day === p.day && o.slot === p.slot)) };
  }
  { const days = options.days || DAY_NAMES; activeCooked = days.length * 2 - (options.out || []).filter((o) => days.includes(o.day) && (o.slot === "Lunch" || o.slot === "Dinner")).length; }
  // Two burger meals a week, planted as standing pins so no budget pass can drop them. Then, if one is due,
  // one "once in a while" meal (gnocchi, gochujang...).
  options = { ...options, pins: [...(options.pins || []), ...burgerPins(options)] };
  options = { ...options, pins: [...options.pins, ...rarePins(options)] };
  if (!options.legacy) {
    const usable = usablePins(options.pins, options.blocked);
    // One build is the plan. Only if it still lands over its limit (rare, and only when little can be swapped)
    // is it built again, up to six more times, keeping the cheapest.
    const lv = options.leftovers || {};
    const overBy = (w) => Math.max(weeklyCostOf(w, lv, [], costMode.till) - budgetCap, options.firstShopAim ? weeklyCostOf(w, lv, [], true) - FIRST_SHOP_HARD : -Infinity);
    let built = buildWeek(targets, budgetCap, options);
    const t0 = performance.now();
    for (let r = 0; r < 6 && overBy(built) > 0.0001 && performance.now() - t0 < 300; r++) { const again = buildWeek(targets, budgetCap, options); if (overBy(again) < overBy(built)) built = again; }
    const withC = (options.favour || []).length ? withCravings(built, targets, budgetCap, { ...options, pins: usable, leftovers: options.leftovers || {} }) : built;
    const homeBy = {};
    // day totals already hold the home meal (dishes + carb), so nothing is added here
    const late = replaceLate(withC, targets, budgetCap, { pins: usable, blocked: options.blocked || {}, leftovers: options.leftovers || {} });
    const out = nudgeProtein(late, targets, budgetCap, options.leftovers || {}, homeBy);
    return out;
  }
  // Pins narrow the search space, so allow more tries to find an affordable fit.
  if (options.pins?.length) attempts = Math.max(attempts, 120);
  const leftovers = options.leftovers || {};
  let best = null, bestScore = Infinity;
  let bestCompliant = null, bestCompliantScore = Infinity, compliantSeen = 0;
  // A week with two different dinners is never "best", however it scores.
  const varied = (w) => ["Lunch", "Dinner"].every((slot) =>
    new Set(w.map((d) => d.meals.find((m) => m.slot === slot)).filter((m) => m && !m.eatOut).map((m) => m.id)).size >= 3)
    && Object.keys(proteinCounts(w)).length >= 3 && Object.entries(proteinCounts(w)).every(([p, n]) => n <= proteinMax(p))
    && flavoursInWeek(w).size <= MAX_FLAVOURS
    && ruleBreakTotal(w, options.pins) === 0;

  let anyClean = false;
  // If none of the first attempts obeys the agreed rules, keep trying (up to as many again).
  for (let i = 0; i < attempts * 2; i++) {
    if (i >= attempts && anyClean) break;
    const candidate = generateCandidateWeek(targets, budgetCap, options);
    // Cost the candidate as it will actually be shopped for — pins already
    // applied inside generateCandidateWeek — so we never accept a week that
    // only looks affordable before the user's rules are honoured.
    const cost = weekCost(candidate, leftovers);
    const sc = scoreWeek(candidate, targets, budgetCap, options.favour || [], leftovers, options.lastFish || null);

    if (sc < bestScore) { bestScore = sc; best = candidate; }
    const better = !bestCompliant || (varied(candidate) && !varied(bestCompliant)) || (varied(candidate) === varied(bestCompliant) && sc < bestCompliantScore);
    // Nothing may be planned past its date (pinned meals are the one exception: he asked for them).
    const gonePinned = (usablePins(options.pins, options.blocked) || []);
    const stale = candidate.some((d, di) => d.meals.some((m) => !m.eatOut && lateOn(m, di) && !gonePinned.some((p) => p.day === d.day && p.slot === m.slot)));
    if (stale) continue;
    // A week that breaks an agreed rule (10 egg meals, 4 burgers) is never "compliant", however cheap.
    const clean = ruleBreakTotal(candidate, gonePinned) === 0;
    if (clean) anyClean = true;
    if (cost <= budgetCap && clean) compliantSeen++;
    if (cost <= budgetCap && clean && better) {
      bestCompliantScore = sc;
      bestCompliant = candidate;
    }
    // Stop once a few weeks that fit the budget and the variety rules have been compared.
    if (bestCompliant && varied(bestCompliant) && (bestCompliantScore < 60 || compliantSeen >= 6)) break;
  }

  // Every attempt already ran the full swap-then-trim pipeline on its own candidate
  // and still couldn't fit — but don't just hand back the best-scoring one over
  // budget. Give it one more, harder round: trimming can change which meal is now
  // the priciest, so a fresh swap pass can still find cuts the candidate's own
  // build never got the chance to re-check, and a lower trim floor squeezes what's
  // left. Never makes the week costlier, so it's always a fair swap for `best`.
  if (!bestCompliant && best) {
    let salvage = enforceBudget(best, targets, budgetCap, 20, usablePins(options.pins, options.blocked), options.blocked || {}, leftovers);
    salvage = trimToBudget(salvage, targets, budgetCap, { leftovers, floor: 100, passes: 20, hard: true });
    if (weekCost(salvage, leftovers) > budgetCap) {
      salvage = packAwareRebalance(salvage, targets, budgetCap, { held: usablePins(options.pins, options.blocked), blocked: options.blocked || {}, leftovers });
      salvage = trimToBudget(salvage, targets, budgetCap, { leftovers, floor: 100, passes: 20, hard: true });
    }

    // Still over. Give up variety gradually — swap the priciest meals for cheaper
    // ones and stop the moment it fits. Collapsing straight to the cheapest
    // possible week made every plan near-identical whenever a standing rule was
    // in play (2 distinct dinners out of 7), and a monotonous week he won't cook
    // is not a win. The cheapest week stays as the true last resort.
    if (weekCost(salvage, leftovers) > budgetCap) {
      salvage = rebalanceAfterSwap(salvage, targets, budgetCap, {
        pins: options.pins || [], blocked: options.blocked || {}, leftovers,
      });
    }
    if (weekCost(salvage, leftovers) > budgetCap) {
      const floorWeek = cheapestWeek(targets, budgetCap, options);
      // The floor week is only an option if it obeys the agreed rules; otherwise fitToCap below trims
      // and, if it has to, leaves a slot open.
      if (ruleBreakTotal(floorWeek, usablePins(options.pins, options.blocked)) === 0 && weekCost(floorWeek, leftovers) < weekCost(salvage, leftovers)) salvage = floorWeek;
    }
    best = salvage;
  }

  // Always prefer a week that fits the budget, even if another scored marginally
  // better on macros — going over budget is the one thing the user ruled out.
  const chosen = bestCompliant || best;
  const finished = chosen ? withCravings(chosen, targets, budgetCap, { ...options, pins: usablePins(options.pins, options.blocked), leftovers }) : chosen;
  if (!finished) return finished;
  const fitted = fitToCap(finished, targets, budgetCap, { pins: usablePins(options.pins, options.blocked), blocked: options.blocked || {}, leftovers });
  const homeByDay = {};
  return nudgeProtein(replaceLate(fitted, targets, budgetCap, { pins: usablePins(options.pins, options.blocked), blocked: options.blocked || {}, leftovers }), targets, budgetCap, leftovers, homeByDay);
}
