// foodDatabase.js
// Structured ingredient data. Macros are per 100g raw unless noted.
// storageDays = { fridge, freezer } — used to power the "what's in the larder" feature.
// Corn intentionally excluded (disliked). No allergies on file.

import { catalogue } from "./catalogue.js";
import { APP_ID } from "./engine/generate.js";

export const proteins = [
  { id: "chicken_breast", name: "Chicken breast", kcal: 165, protein: 31, carbs: 0, fat: 3.6, potassium: 256, storageDays: { fridge: 2, freezer: 270 }, tags: ["versatile"] },
  { id: "chicken_thigh", name: "Chicken thigh", kcal: 209, protein: 26, carbs: 0, fat: 10.9, potassium: 229, storageDays: { fridge: 2, freezer: 270 }, tags: ["versatile", "juicy"] },
  { id: "salmon", name: "Salmon fillets", kcal: 208, protein: 20, carbs: 0, fat: 13, potassium: 363, storageDays: { fridge: 1, freezer: 90 }, tags: ["omega3"] },
  // Raw, peeled, frozen king prawns. Two meals of 200g from a 400g pack.
  { id: "prawns", name: "Raw king prawns", kcal: 70, protein: 16, carbs: 0, fat: 0.7, potassium: 180, storageDays: { fridge: 1, freezer: 180 }, tags: ["shellfish"] },
  { id: "steak", name: "Sirloin steak", kcal: 206, protein: 29, carbs: 0, fat: 9, storageDays: { fridge: 3, freezer: 180 }, tags: ["treat"] },
  { id: "beef_mince_5", name: "Beef mince (5% fat)", kcal: 137, protein: 22, carbs: 0, fat: 5, potassium: 318, storageDays: { fridge: 2, freezer: 120 }, tags: ["versatile"] },
  { id: "turkey_mince", name: "Turkey mince", kcal: 120, protein: 21, carbs: 0, fat: 3.5, storageDays: { fridge: 2, freezer: 120 }, tags: ["lean"] },
  { id: "eggs", name: "Eggs", kcal: 143, protein: 13, carbs: 1, fat: 10, potassium: 126, unit: "each", gPerUnit: 55, kcalPerUnit: 78, proteinPerUnit: 6.5, storageDays: { fridge: 21, freezer: 0 }, tags: ["breakfast"] },
  // Ready-made reduced-fat quarter pounders, which is what he buys for burger night, not mince.
  { id: "qp_burger", name: "Quarter pounder beef burger", kcal: 257, protein: 26, carbs: 3.3, fat: 15, fibre: 0.5, potassium: 300, unit: "each", gPerUnit: 113.5, kcalPerUnit: 292, proteinPerUnit: 29.5, storageDays: { fridge: 3, freezer: 90 }, tags: ["treat"] },
  // Bought as a snack on its own, never cooked into a meal.
  { id: "pepperoni", name: "Sliced pepperoni", kcal: 479, protein: 22, carbs: 1, fat: 43, potassium: 300, storageDays: { fridge: 21, freezer: 0 }, tags: ["snack"] },
  { id: "pork_tenderloin", name: "Pork tenderloin", kcal: 143, protein: 26, carbs: 0, fat: 3.5, storageDays: { fridge: 3, freezer: 180 }, tags: ["lean", "new"] },
  { id: "whey", name: "Whey protein (1 scoop ~30g)", kcal: 120, protein: 24, carbs: 3, fat: 1.5, unit: "scoop", storageDays: { fridge: 0, freezer: 0 }, tags: ["standalone_only"] },
];

export const pantry = [
  { id: "breadcrumbs", name: "Breadcrumbs / panko", kcal: 395, protein: 13, carbs: 72, fat: 5, storageDays: { fridge: 0, freezer: 0 }, pantryLife: 365 },
  { id: "flour", name: "Plain flour", kcal: 364, protein: 10, carbs: 76, fat: 1, storageDays: { fridge: 0, freezer: 0 }, pantryLife: 365 },
  { id: "cheese", name: "Cheddar cheese", kcal: 402, protein: 25, carbs: 1.3, fat: 33, storageDays: { fridge: 21, freezer: 180 } },
  { id: "tortilla", name: "Flour tortilla", kcal: 289, protein: 8, carbs: 48, fat: 7, unit: "each", gPerUnit: 50, kcalPerUnit: 145, proteinPerUnit: 4, storageDays: { fridge: 10, freezer: 90 } },
];

export const carbs = [
  // Quantities are cooked weight, which is how a microwave pouch is sold (250g).
  { id: "rice", name: "Microwave jasmine rice", kcal: 143, protein: 2.9, carbs: 28.2, fat: 1.9, fibre: 0.7, potassium: 35, sodium: 10, storageDays: { fridge: 0, freezer: 0 }, pantryLife: 270 },
  { id: "potato", name: "Potato", kcal: 87, protein: 2, carbs: 20, fat: 0.1, fibre: 2.2, potassium: 425, storageDays: { fridge: 21, freezer: 0 } },
  { id: "sweet_potato", name: "Sweet potato", kcal: 86, protein: 1.6, carbs: 20, fat: 0.1, fibre: 3, potassium: 337, storageDays: { fridge: 14, freezer: 0 } },
  { id: "pasta", name: "Rigatoni (dry weight)", kcal: 356, protein: 12, carbs: 72, fat: 1.5, fibre: 3, potassium: 44, storageDays: { fridge: 0, freezer: 0 }, pantryLife: 730 },
  { id: "pita", name: "Pita / flatbread", kcal: 275, protein: 9, carbs: 55, fat: 1.2, unit: "each", gPerUnit: 60, kcalPerUnit: 165, proteinPerUnit: 5.5, storageDays: { fridge: 5, freezer: 90 } },
  // Jason's The Great White, which he's started buying. Counted in slices:
  // a 450g loaf is about 7 (Ocado label). Potassium isn't on the label, so
  // it's a typical white sourdough figure.
  { id: "sourdough", name: "Sourdough", kcal: 237, protein: 9.7, carbs: 46.4, fat: 0.7, fibre: 3.0, potassium: 120, sodium: 320, unit: "each", gPerUnit: 64, kcalPerUnit: 152, proteinPerUnit: 6.2, storageDays: { fridge: 5, freezer: 30 } },
  { id: "oats", name: "Oats", kcal: 389, protein: 17, carbs: 66, fat: 7, fibre: 10, potassium: 429, storageDays: { fridge: 0, freezer: 0 }, pantryLife: 365 },
  { id: "naan", name: "Plain naan", kcal: 271, protein: 7.9, carbs: 48, fat: 4.5, fibre: 2.5, potassium: 120, unit: "each", gPerUnit: 120, kcalPerUnit: 325, proteinPerUnit: 9.5, storageDays: { fridge: 5, freezer: 90 } },
  { id: "burger_bun", name: "Large seeded burger bun", kcal: 290, protein: 11, carbs: 47, fat: 6, fibre: 4, potassium: 120, unit: "each", gPerUnit: 85, kcalPerUnit: 247, proteinPerUnit: 9.4, storageDays: { fridge: 5, freezer: 90 } },
  { id: "granola", name: "High-protein granola", kcal: 416, protein: 21, carbs: 44, fat: 15, fibre: 18, potassium: 450, storageDays: { fridge: 0, freezer: 0 }, pantryLife: 180 },
  // Amoy Straight to Wok medium noodles: a 150g pouch is one portion, two to a pack. Counted in pouches.
  { id: "wok_noodles", name: "Straight-to-wok noodles", kcal: 140, protein: 4.5, carbs: 29, fat: 0.9, fibre: 1.5, potassium: 60, unit: "each", gPerUnit: 150, kcalPerUnit: 210, proteinPerUnit: 6.8, storageDays: { fridge: 0, freezer: 0 }, pantryLife: 180 },
  { id: "rice_noodles", name: "Rice noodles (dry weight)", kcal: 360, protein: 6.5, carbs: 80, fat: 0.6, storageDays: { fridge: 0, freezer: 0 }, pantryLife: 365 },
];

export const veg = [
  // He doesn't buy fresh veg, so the veg he'll actually eat is frozen: no
  // waste, microwaves in minutes.
  { id: "broccoli", name: "Frozen broccoli florets", kcal: 34, protein: 2.8, carbs: 4, fat: 0.4, fibre: 2.6, potassium: 316, storageDays: { fridge: 2, freezer: 365 } },
  { id: "asparagus", name: "Asparagus", kcal: 20, protein: 2.2, carbs: 3.9, fat: 0.1, storageDays: { fridge: 4, freezer: 240 } },
  { id: "spinach", name: "Frozen leaf spinach", kcal: 23, protein: 2.9, carbs: 1.1, fat: 0.4, fibre: 2.2, potassium: 466, storageDays: { fridge: 2, freezer: 365 } },
  { id: "cucumber", name: "Cucumber", kcal: 15, protein: 0.7, carbs: 3.6, fat: 0.1, fibre: 0.5, potassium: 147, storageDays: { fridge: 7, freezer: 0 } },
  { id: "zucchini", name: "Zucchini / courgette", kcal: 17, protein: 1.2, carbs: 3.1, fat: 0.3, storageDays: { fridge: 5, freezer: 240 } },
  { id: "peppers", name: "Bell peppers", kcal: 31, protein: 1, carbs: 6, fat: 0.3, fibre: 2.1, potassium: 211, storageDays: { fridge: 10, freezer: 240 } },
  { id: "cherry_tomato", name: "Cherry tomatoes", kcal: 18, protein: 0.9, carbs: 3.9, fat: 0.2, fibre: 1.2, potassium: 237, storageDays: { fridge: 7, freezer: 0 } },
  { id: "mushroom", name: "Mushroom", kcal: 22, protein: 3.1, carbs: 3.3, fat: 0.3, storageDays: { fridge: 5, freezer: 240 } },
  { id: "celery", name: "Celery", kcal: 16, protein: 0.7, carbs: 3, fat: 0.2, storageDays: { fridge: 14, freezer: 0 } },
  // M&S Edamame Beans: chilled and podded, so it goes off in days, not months.
  { id: "edamame", name: "Fresh edamame beans", kcal: 125, protein: 12, carbs: 6, fat: 5.5, fibre: 5, potassium: 436, storageDays: { fridge: 4, freezer: 0 } },
  { id: "guacamole", name: "Guacamole", kcal: 158, protein: 2.1, carbs: 2, fat: 14, fibre: 6.8, potassium: 400, storageDays: { fridge: 3, freezer: 0 } },
  { id: "avocado", name: "Avocado", kcal: 160, protein: 2, carbs: 8.5, fat: 15, fibre: 6.7, potassium: 485, storageDays: { fridge: 5, freezer: 0 } },
];

// Snack-only items with no price in the Ocado scan: priced as estimates, so they show as estimates on the list.
export const snackFoods = [
  { id: "carrots", name: "Carrots", kcal: 41, protein: 0.9, carbs: 10, fat: 0.2, fibre: 2.8, potassium: 320, storageDays: { fridge: 21, freezer: 0 } },
  { id: "hummus", name: "Hummus", kcal: 166, protein: 8, carbs: 14, fat: 10, fibre: 6, potassium: 228, storageDays: { fridge: 7, freezer: 0 } },
];

export const fruit = [
  { id: "kiwi", name: "Kiwi", kcal: 61, protein: 1.1, carbs: 15, fat: 0.5, fibre: 3, potassium: 312, storageDays: { fridge: 14, freezer: 0 } },
  { id: "orange", name: "Orange", kcal: 47, protein: 0.9, carbs: 12, fat: 0.1, fibre: 2.4, potassium: 181, storageDays: { fridge: 21, freezer: 0 } },
  { id: "pineapple", name: "Pineapple", kcal: 50, protein: 0.5, carbs: 13, fat: 0.1, fibre: 1.4, potassium: 109, storageDays: { fridge: 5, freezer: 180 } },
  { id: "grapes", name: "Grapes", kcal: 69, protein: 0.7, carbs: 18, fat: 0.2, fibre: 0.9, potassium: 191, storageDays: { fridge: 7, freezer: 0 } },
  { id: "berries", name: "Frozen strawberries", kcal: 32, protein: 0.7, carbs: 7.7, fat: 0.3, fibre: 2, potassium: 153, storageDays: { fridge: 2, freezer: 240 } },
  // Typical values per 100g for blueberries. Priced from the Ocado frozen bag in the scan; no fresh blueberry price is in the scan.
  { id: "blueberries", name: "Frozen blueberries", kcal: 57, protein: 0.7, carbs: 14.5, fat: 0.3, fibre: 2.4, potassium: 77, storageDays: { fridge: 2, freezer: 240 } },
  { id: "watermelon", name: "Watermelon", kcal: 30, protein: 0.6, carbs: 8, fat: 0.2, storageDays: { fridge: 7, freezer: 0 } },
  { id: "banana", name: "Banana", kcal: 89, protein: 1.1, carbs: 23, fat: 0.3, fibre: 2.6, potassium: 358, storageDays: { fridge: 5, freezer: 60 } },
  { id: "apple", name: "Apple", kcal: 52, protein: 0.3, carbs: 14, fat: 0.2, storageDays: { fridge: 21, freezer: 0 } },
  { id: "mango", name: "Frozen mango chunks", kcal: 52, protein: 0.7, carbs: 10, fat: 0.6, fibre: 1.6, potassium: 168, storageDays: { fridge: 2, freezer: 365 } },
];

export const dairy = [
  { id: "milk", name: "Milk (semi-skimmed)", kcal: 50, protein: 3.6, carbs: 4.8, fat: 1.8, potassium: 150, storageDays: { fridge: 7, freezer: 0 } },
  { id: "coconut_water", name: "Coconut water", kcal: 19, protein: 0.7, carbs: 3.7, fat: 0.2, potassium: 250, storageDays: { fridge: 5, freezer: 0 } },
  // The Estate Dairy 10% label: the 10% is fat, not protein.
  { id: "greek_yoghurt", name: "Greek yoghurt", kcal: 166, protein: 9.8, carbs: 4.6, fat: 10.6, potassium: 141, storageDays: { fridge: 10, freezer: 0 } },
  { id: "feta", name: "Feta", kcal: 264, protein: 14, carbs: 4, fat: 21, storageDays: { fridge: 14, freezer: 0 } },
];

export const sauces = [
  { id: "soy", name: "Soy sauce", tags: ["chinese", "japanese"], pantryLife: 730 },
  { id: "tahini", name: "Tahini", tags: ["middle_eastern", "mediterranean"], pantryLife: 365 },
  { id: "chilli_flakes", name: "Chilli flakes", tags: ["all"], pantryLife: 730 },
  { id: "curry_paste", name: "Curry paste", tags: ["indian"], pantryLife: 180 },
  { id: "salsa", name: "Salsa", tags: ["mexican"], pantryLife: 14 },
  { id: "sesame_oil", name: "Sesame oil", tags: ["chinese", "japanese"], pantryLife: 365 },
  { id: "peanut_butter", name: "Peanut butter", tags: ["breakfast", "snack"], pantryLife: 180 },
];

// Sauces and rubs that go into meals. The `sauces` list above is flavour tags
// only; these have macros and prices so they show up on the shop.
export const cookingSauces = [
  { id: "tikka_sauce", name: "Tikka masala sauce", kcal: 71, protein: 1.6, carbs: 8.3, fat: 3.2, fibre: 1.5, potassium: 200, storageDays: { fridge: 3, freezer: 0 } },
  { id: "pasta_sauce", name: "Tomato pasta sauce", kcal: 46, protein: 1.4, carbs: 7.9, fat: 0.6, fibre: 1.4, potassium: 300, sodium: 268, storageDays: { fridge: 5, freezer: 0 } },
  { id: "soy_sauce", name: "Soy sauce", kcal: 106, protein: 2.7, carbs: 23.7, fat: 0, sodium: 7000, storageDays: { fridge: 0, freezer: 0 }, pantryLife: 730 },
  // From home: it is in the kitchen already, so it never goes on the shop list and costs nothing here.
  { id: "xo_sauce", name: "XO sauce (from home)", kcal: 420, protein: 14, carbs: 20, fat: 31, sodium: 3000, storageDays: { fridge: 0, freezer: 0 }, pantryLife: 365 },
  // Single-use stir-fry sachets (Blue Dragon style, ~120g, about £1): bought only in a week a meal needs one, so no bottle sits in the cupboard.
  { id: "teriyaki_sachet", name: "Teriyaki stir-fry sachet", kcal: 110, protein: 1.5, carbs: 24, fat: 0.5, unit: "each", gPerUnit: 120, kcalPerUnit: 130, proteinPerUnit: 1.8, storageDays: { fridge: 0, freezer: 0 }, pantryLife: 365 },
  { id: "hoisin_sachet", name: "Hoisin stir-fry sachet", kcal: 130, protein: 1.5, carbs: 27, fat: 1.5, unit: "each", gPerUnit: 120, kcalPerUnit: 156, proteinPerUnit: 1.8, storageDays: { fridge: 0, freezer: 0 }, pantryLife: 365 },
  { id: "mirin_sachet", name: "Mirin sachet", kcal: 230, protein: 0.2, carbs: 43, fat: 0, unit: "each", gPerUnit: 30, kcalPerUnit: 69, proteinPerUnit: 0, storageDays: { fridge: 0, freezer: 0 }, pantryLife: 365 },
  { id: "honey", name: "Honey", kcal: 304, protein: 0.3, carbs: 82, fat: 0, storageDays: { fridge: 0, freezer: 0 }, pantryLife: 730 },
  { id: "peri_sauce", name: "Peri-peri sauce", kcal: 49, protein: 0.6, carbs: 1.4, fat: 4.2, sodium: 2080, storageDays: { fridge: 42, freezer: 0 }, pantryLife: 365 },
  { id: "peri_rub", name: "Peri-peri seasoning rub", kcal: 250, protein: 8, carbs: 40, fat: 5, storageDays: { fridge: 0, freezer: 0 }, pantryLife: 365 },
];

// Disliked / excluded — the planner must never select these
export const excluded = ["corn"];

export const fats = [
  { id: "peanut_butter_g", name: "Peanut butter", kcal: 588, protein: 25, carbs: 20, fat: 50, fibre: 6, potassium: 649, storageDays: { fridge: 0, freezer: 0 }, pantryLife: 180 },
  { id: "olive_oil_g", name: "Olive oil spray", kcal: 884, protein: 0, carbs: 0, fat: 100, storageDays: { fridge: 0, freezer: 0 }, pantryLife: 540 },
  { id: "sesame_oil_g", name: "Sesame oil", kcal: 884, protein: 0, carbs: 0, fat: 100, storageDays: { fridge: 0, freezer: 0 }, pantryLife: 365 },
];

// Everything else in the catalogue that the pattern engine cooks with (pastes, spices, frozen veg,
// cheese, gnocchi...). Built from the catalogue so the prices and macros have one source.
function parsePack(pack) {
  const s = String(pack || "").toLowerCase().trim();
  let m;
  if ((m = s.match(/^(\d+)\s*x\s*(\d+(?:\.\d+)?)\s*(?:g|ml)$/))) return +m[1] * +m[2];
  if ((m = s.match(/^(\d+(?:\.\d+)?)\s*kg$/))) return +m[1] * 1000;
  if ((m = s.match(/^(\d+(?:\.\d+)?)\s*l$/))) return +m[1] * 1000;
  if ((m = s.match(/^(\d+(?:\.\d+)?)\s*(?:g|ml)$/))) return +m[1];
  return 500;
}
const NICE = { wedges: "Potato wedges", peppers_frozen: "Frozen peppers", onions_frozen: "Frozen onions", mixed_veg_frozen: "Frozen mixed veg", garlic_frozen: "Frozen garlic", cheddar_light: "Light cheddar", light_mayo: "Light mayo", peri_peri: "Peri-peri sauce" };
const baseIds = new Set([...proteins, ...carbs, ...veg, ...fruit, ...dairy, ...pantry, ...fats, ...cookingSauces].map((x) => x.id));
const PROTEIN_FIX = { coconut_milk: 1.0, light_mayo: 0.5 };
export const extraIngredients = [];
export const extraProducts = {};
export const extraAisle = {};
for (const [key, it] of Object.entries(catalogue.items)) {
  const id = APP_ID[key] || key;
  if (baseIds.has(id) || it.tier === "home" || key === "peas_frozen") continue;
  const mac = { ...it.macros_per_100 }, shelf = it.shelf_days || {};
  // The Ocado label rounds these to 0.0 g, which is not what is in the pack. Real values are about 1 g per 100 g.
  if (PROTEIN_FIX[id] !== undefined) mac.protein = PROTEIN_FIX[id];
  extraIngredients.push({
    id, name: NICE[key] || key.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()),
    kcal: mac.kcal, protein: mac.protein, carbs: mac.carbs, fat: mac.fat, fibre: mac.fibre || 0,
    storageDays: { fridge: Math.min(shelf.opened || 0, 7), freezer: it.tier === "freezer" ? 180 : 0 }, pantryLife: shelf.unopened || 365,
  });
  const size = parsePack(it.pick.pack);
  const prod = { default: 0, estimate: false, packs: [{ name: it.pick.name, size, price: it.pick.price, label: it.pick.pack }] };
  // BUILD_BRIEF section 3: freezer items are assumed in stock and costed by the share used, like
  // the staples above. They were charged as a whole bag every week.
  if (it.tier === "freezer") prod.staple = true;
  if (it.tier === "cupboard") prod.lastsWeeks = size <= 100 ? 40 : 12;
  else if (it.tier === "per_plan" && (shelf.opened || 0) >= 28) prod.lastsWeeks = Math.min(8, Math.floor(shelf.opened / 7));
  else if (it.tier === "per_plan" && shelf.opened) prod.opened = shelf.opened;
  const fresh = shelf.ocado_guaranteed ?? shelf.unopened;
  if (it.tier !== "freezer" && it.tier !== "cupboard" && fresh && fresh <= 14) prod.life = fresh;
  extraProducts[id] = prod;
  extraAisle[id] = it.tier === "freezer" ? "frozen" : ["mozzarella", "cheddar_light", "gnocchi"].includes(key) ? "chilled" : "cupboard";
}

export const allIngredients = [...proteins, ...carbs, ...veg, ...fruit, ...dairy, ...pantry, ...fats, ...cookingSauces, ...snackFoods, ...extraIngredients];

// Macros read off the Ocado product pages (docs/v2/ingredient_catalogue.json,
// macros_source "ocado_label") replace the generic table values. The map is
// app id -> catalogue key. Left out on purpose:
//   pasta         portions are grams off the dry 500g bag, so the row carries the dry label values already.
//   sweet_potato  the M&S frozen label says 42 kcal / 7g carbs per 100g, which
//                 isn't sweet potato; check the pack before trusting it.
const VERIFIED = {
  chicken_breast: "chicken_breast", beef_mince_5: "beef_mince_5", eggs: "eggs", qp_burger: "beef_burgers",
  pepperoni: "pepperoni", rice: "rice_pouch", oats: "oats", sourdough: "sourdough", naan: "naan",
  tortilla: "wraps", granola: "protein_granola", broccoli: "broccoli_frozen",
  spinach: "spinach_frozen", soy_sauce: "soy_sauce", guacamole: "guacamole", berries: "berries_frozen", mango: "mango_frozen",
  milk: "milk", coconut_water: "coconut_water", greek_yoghurt: "greek_yoghurt", peri_sauce: "peri_peri",
  peanut_butter_g: "peanut_butter", peppers: "peppers_frozen",
};
for (const [id, key] of Object.entries(VERIFIED)) {
  const ing = allIngredients.find((x) => x.id === id);
  const m = catalogue.items[key]?.macros_per_100;
  if (!ing || !m || catalogue.items[key].macros_source !== "ocado_label") continue;
  Object.assign(ing, { kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat });
  if (m.fibre != null) ing.fibre = m.fibre;
  if (ing.unit === "each" && ing.gPerUnit) {
    ing.kcalPerUnit = Math.round((m.kcal * ing.gPerUnit) / 100);
    ing.proteinPerUnit = Math.round((m.protein * ing.gPerUnit) / 10) / 10;
  }
}



// How each ingredient is ACTUALLY bought in a UK supermarket.
// unit: what you ask for at the shop. perUnit: grams in one of them (for maths).
export const purchaseUnits = {
  // Meat & fish — genuinely sold by weight
  chicken_breast: { unit: "g", packSize: 500, label: "pack" },
  chicken_thigh:  { unit: "g", packSize: 500, label: "pack" },
  salmon:         { unit: "g", packSize: 240, label: "pack" },
  prawns:         { unit: "g", packSize: 400, label: "pack" },
  steak:          { unit: "steak", perUnit: 250 },
  beef_mince_5:   { unit: "g", packSize: 500, label: "pack" },
  pork_tenderloin:{ unit: "g", packSize: 400, label: "pack" },
  eggs:           { unit: "box of 12", perUnit: 1, boxOf: 12 },

  // Veg — bought as pieces or bags, never weighed out
  cucumber:     { unit: "cucumber", perUnit: 300 },
  zucchini:     { unit: "courgette", perUnit: 200 },
  peppers:      { unit: "pepper", perUnit: 160 },
  avocado:      { unit: "avocado", perUnit: 150 },
  broccoli:     { unit: "head", perUnit: 350 },
  asparagus:    { unit: "bunch", perUnit: 200 },
  spinach:      { unit: "bag", perUnit: 250, size: "250g" },
  cherry_tomato:{ unit: "punnet", perUnit: 250, size: "250g" },
  mushroom:     { unit: "punnet", perUnit: 250, size: "250g" },
  celery:       { unit: "bunch", perUnit: 400 },
  sweet_potato: { unit: "sweet potato", perUnit: 250 },
  potato:       { unit: "bag", perUnit: 2000, size: "2kg" },

  // Fruit
  banana:     { unit: "banana", perUnit: 120 },
  kiwi:       { unit: "kiwi", perUnit: 75 },
  orange:     { unit: "orange", perUnit: 140 },
  pineapple:  { unit: "pineapple", perUnit: 900 },
  grapes:     { unit: "punnet", perUnit: 400, size: "400g" },
  apple:      { unit: "apple", perUnit: 180 },
  berries:    { unit: "punnet", perUnit: 250, size: "250g" },
  blueberries: { unit: "bag", perUnit: 350, size: "350g" },
  mango:      { unit: "mango", perUnit: 300 },
  watermelon: { unit: "quarter melon", perUnit: 1500 },

  // Store cupboard — buy the jar/bag once, lasts weeks
  peanut_butter_g: { unit: "jar", perUnit: 340, size: "340g", bulk: true },
  olive_oil_g:     { unit: "bottle", perUnit: 500, size: "500ml", bulk: true },
  sesame_oil_g:    { unit: "bottle", perUnit: 250, size: "250ml", bulk: true },
  rice:            { unit: "bag", perUnit: 1000, size: "1kg", bulk: true },
  oats:            { unit: "bag", perUnit: 1000, size: "1kg", bulk: true },
  pasta:           { unit: "bag", perUnit: 500, size: "500g", bulk: true },
  rice_noodles:    { unit: "pack", perUnit: 250, size: "250g", bulk: true },
  breadcrumbs:     { unit: "pack", perUnit: 200, size: "200g", bulk: true },
  flour:           { unit: "bag", perUnit: 1000, size: "1kg", bulk: true },

  // Chilled
  greek_yoghurt: { unit: "tub", perUnit: 1000, size: "1kg" },
  milk:          { unit: "bottle", perUnit: 2000, size: "2L" },
  coconut_water: { unit: "carton", perUnit: 1000, size: "1L" },
  cheese:        { unit: "block", perUnit: 250, size: "250g" },
  feta:          { unit: "block", perUnit: 200, size: "200g" },
  tortilla:      { unit: "pack of 8", perUnit: 1, boxOf: 8 },
  pita:          { unit: "pack of 6", perUnit: 1, boxOf: 6 },
};

// Plain-English shopping guidance. What good looks like, what to avoid.
export const shoppingGuide = {
  avocado: {
    pick: "Hold it in your palm and press gently near the stem. It should give a little, like pressing the tip of your nose. That's ripe.",
    avoid: "Rock hard means it won't be ready for days. Mushy or dented means it's already gone brown inside. If the little stem cap falls off easily and it's brown underneath, leave it.",
  },
  banana: {
    pick: "Yellow with a bit of green at the ends if you want them to last the week. Fully yellow with small brown freckles if you're eating them in the next day or two.",
    avoid: "Big black patches or a smell coming off them — those are only good for baking.",
  },
  berries: {
    pick: "Look at the bottom of the punnet through the plastic. It should be dry and clean.",
    avoid: "Any juice stains or squashed fruit at the bottom, or a white fuzzy bit on any berry. One mouldy one spreads to the rest in a day.",
  },
  cucumber: {
    pick: "Firm all the way along, dark green, no soft spots.",
    avoid: "Bendy ends or yellowing skin. Yellow means it's old and will taste bitter.",
  },
  zucchini: {
    pick: "Small to medium, firm, shiny skin. Smaller ones taste better.",
    avoid: "Huge ones — they go watery and seedy. Any wrinkly or soft patches.",
  },
  peppers: {
    pick: "Heavy for their size, tight shiny skin, firm green stalk.",
    avoid: "Wrinkles, soft spots, or a dried-out looking stalk.",
  },
  broccoli: {
    pick: "Tight dark green florets, firm stalk.",
    avoid: "Yellowing florets or a rubbery stalk — that's old and will taste bitter.",
  },
  asparagus: {
    pick: "Firm straight spears with tight closed tips.",
    avoid: "Tips that look wet, mushy or are starting to open up. Dried-out woody ends.",
  },
  spinach: {
    pick: "Bright green, dry leaves. Give the bag a gentle squeeze — should feel light and loose.",
    avoid: "Any slimy or dark wet leaves in the bag. It'll turn the whole bag within a day.",
  },
  cherry_tomato: {
    pick: "Deep colour, taut skin, still on the vine if you can — they taste better and last longer.",
    avoid: "Split skins or wrinkles. Never keep them in the fridge, it kills the flavour.",
  },
  mushroom: {
    pick: "Dry, firm, closed underneath.",
    avoid: "Slimy patches or dark wet spots. Store in paper, not plastic — plastic makes them sweat.",
  },
  sweet_potato: {
    pick: "Firm all over, smooth skin, no soft ends.",
    avoid: "Sprouting, wrinkly skin, or soft dark patches.",
  },
  potato: {
    pick: "Firm with no green tinge.",
    avoid: "Green skin or sprouting eyes — cut those bits off or don't buy it. Keep them dark or they go green.",
  },
  mango: {
    pick: "Squeeze gently — slight give like a ripe avocado. Smell the stem end; it should smell sweet.",
    avoid: "Rock hard (needs days), or wrinkly and leaking. Colour doesn't tell you much, go by feel and smell.",
  },
  kiwi: {
    pick: "Press gently — a little give means ready to eat. Firm ones ripen on the counter in a few days.",
    avoid: "Mushy spots or wrinkled skin. Rock hard is fine if you're not eating it tonight.",
  },
  orange: {
    pick: "Heavy for its size — that means juicy. Skin should be firm with a slight give.",
    avoid: "Light ones feel hollow and will be dry. Soft or mouldy patches near the top.",
  },
  pineapple: {
    pick: "Smell the base — it should smell sweet. Tug a leaf from the middle; if it comes out with a little resistance, it's ripe.",
    avoid: "No smell at all means underripe. A fermented or boozy smell means it's gone over.",
  },
  grapes: {
    pick: "Firmly attached to green, bendy stems. A dusty white bloom on the skin is a good sign, not dirt.",
    avoid: "Brown brittle stems, or loose grapes rolling around the bottom of the bag.",
  },
  watermelon: {
    pick: "Heavy for its size with a creamy yellow patch where it sat on the ground. Tap it — should sound hollow.",
    avoid: "White or missing ground patch means it was picked too early and will taste of nothing.",
  },
  apple: {
    pick: "Firm with no bruises, smells faintly sweet.",
    avoid: "Soft spots or wrinkly skin around the stem.",
  },
  celery: {
    pick: "Tight straight stalks, crisp leaves.",
    avoid: "Limp bendy stalks or yellow leaves.",
  },
  salmon: {
    pick: "Bright pink-orange, firm, no gaps in the flesh. Should smell of the sea, not fishy.",
    avoid: "Dull grey edges, browning, or a strong fishy smell. Use within 2 days or freeze it the day you buy it.",
  },
  chicken_breast: { pick: "Pale pink, plump, no grey.", avoid: "Grey tinge, slimy feel or a sour smell. Freeze anything you won't cook in 2 days." },
  chicken_thigh:  { pick: "Pink with a bit of fat marbling — that's what keeps it juicy.", avoid: "Grey patches or sliminess." },
  steak:          { pick: "Deep red with white fat running through it. Thicker cuts are more forgiving to cook.", avoid: "Brown-grey colour or yellow fat." },
  beef_mince_5:   { pick: "Bright red on the outside.", avoid: "Brown or grey throughout, or liquid pooling in the pack." },
  eggs:           { pick: "Open the box and check none are cracked.", avoid: "Any cracks at all." },
  greek_yoghurt:  { pick: "Buy the biggest tub — much cheaper per gram and you use it daily.", avoid: "Anything labelled 'Greek style' if you want the protein; real Greek yoghurt has roughly double." },
};

// Rough UK price estimates — per 100g unless the ingredient is unit-priced (eggs).
// Only used now for things that have never turned up in one of his orders;
// anything he actually buys is priced from `products` below.
export const pricePer100g = {
  chicken_breast: 0.9, chicken_thigh: 0.7, salmon: 2.2, steak: 2.6, beef_mince_5: 1.1,
  turkey_mince: 1.0, pork_tenderloin: 1.3, rice: 0.15, potato: 0.1, sweet_potato: 0.2,
  pasta: 0.12, pita: 0.3, sourdough: 0.35, oats: 0.15, rice_noodles: 0.35,
  broccoli: 0.25, asparagus: 0.7, spinach: 0.4, cucumber: 0.2, zucchini: 0.3,
  peppers: 0.5, cherry_tomato: 0.5, mushroom: 0.4, celery: 0.2, edamame: 0.6,
  avocado: 0.8, berries: 1.2, blueberries: 0.89, carrots: 0.1, hummus: 0.5, watermelon: 0.15, banana: 0.2, apple: 0.25, mango: 0.4,
  greek_yoghurt: 0.28, feta: 1.0, kiwi: 0.5, orange: 0.25, pineapple: 0.3, grapes: 0.6, milk: 0.09, coconut_water: 0.25, breadcrumbs: 0.35, peanut_butter_g: 0.6, olive_oil_g: 0.7, sesame_oil_g: 1.2, flour: 0.15, cheese: 0.9, tortilla: 0.45,
};
export const priceEach = { eggs: 0.28 };

// What he actually buys, taken from his Ocado orders (27 Sep – 3 Nov 2026).
// `size` is in the ingredient's own unit: grams (ml count as grams), or for an
// ingredient counted `each`, how many come in the pack.
//   fixed       the same product every order
//   otherwise   a category: `packs` are the products he switches between and
//               `default` is the one to plan around
//   lastsWeeks  a cupboard staple opened once and used across several weeks.
//               Its weekly cost is the pack spread over that many weeks, not
//               the whole pack every week.
//   life        last day it's still good, counted from delivery (day 0).
//               From Ocado's "Life Xd+" guarantee, which excludes delivery
//               day, or from what he's told me when Ocado doesn't say.
//   freezable   can go in the freezer on delivery day, so a meal after
//               `life` is fine as long as the list says to freeze it.
//   opened      days a pack keeps once opened. Uses spread wider than that
//               need another pack, and the list buys it.
//   checked     false where the price or macros came from a web lookup rather
//               than one of his receipts or a label — worth a look on Ocado.
export const products = {
  // One meal is the whole pack (two fillets).
  salmon:         { fixed: true, life: 2, freezable: true, packs: [{ name: "Ocado 2 Salmon Skin On Mid/Tail Fillets", size: 240, price: 4.55, label: "240g pack of 2 fillets" }] },
  // Two meals of 200g. Rule: of the raw peeled king prawns on offer, take the biggest with the lowest price per kg that week.
  prawns:         { fixed: true, opened: 2, freezable: true, share: true, packs: [{ name: "Tiger Delight Large Raw Peeled King Prawns", size: 400, price: 6.00, label: "400g bag" }] },
  // Chilled, so it keeps days, not weeks: the planner puts it early in the week.
  edamame:        { fixed: true, life: 4, packs: [{ name: "M&S Edamame Beans", size: 160, price: 2.20, label: "160g bag" }] },
  // Amoy Straight to Wok, medium (udon or rice are the same price). One pouch is one portion.
  wok_noodles:    { default: 0, packs: [{ name: "Amoy Straight to Wok Noodles", size: 2, price: 2.15, label: "2 × 150g pouches" }] },
  sesame_oil_g:   { default: 0, lastsWeeks: 12, packs: [{ name: "Sesame oil", size: 250, price: 3.00, label: "250ml bottle" }] },
  soy_sauce:      { default: 0, lastsWeeks: 8, packs: [{ name: "M&S Dark Soy Sauce", size: 150, price: 1.20, label: "150ml bottle" }] },
  // His own, from home: never on the list, costs nothing.
  // Single-use sachets, ~£1 each, a whole sachet per meal. Estimates until the Ocado page is read.
  teriyaki_sachet: { fixed: true, packs: [{ name: "Blue Dragon Teriyaki Stir Fry Sauce", size: 1, price: 1.00, label: "120g sachet" }] },
  hoisin_sachet:   { fixed: true, packs: [{ name: "Blue Dragon Hoisin Stir Fry Sauce", size: 1, price: 1.00, label: "120g sachet" }] },
  mirin_sachet:    { fixed: true, packs: [{ name: "Mirin sachet (or smallest mirin)", size: 1, price: 1.10, label: "single use" }] },
  honey:           { default: 0, lastsWeeks: 20, packs: [{ name: "Clear Honey", size: 340, price: 2.50, label: "340g squeezy jar" }] },
  xo_sauce:       { fixed: true, home: true, packs: [{ name: "XO sauce (from home)", size: 240, price: 0, label: "from home" }] },
  chicken_breast: { fixed: true, life: 2, freezable: true, packs: [{ name: "Ocado British Chicken Breast Fillets", size: 650, price: 4.95, label: "650g pack" }] },
  beef_mince_5:   { fixed: true, life: 7, packs: [{ name: "Ocado Fresher For Longer Lean Beef Steak Mince 5%", size: 500, price: 5.05, label: "500g pack" }] },
  eggs:           { fixed: true, packs: [{ name: "Ocado Medium Free Range Eggs", size: 12, price: 2.95, label: "box of 12" }] },
  qp_burger:      { fixed: true, life: 5, freezable: true, packs: [{ name: "Ocado Reduced Fat Quarter Pounder Burgers", size: 4, price: 4.75, label: "454g pack of 4" }] },
  granola:        { fixed: true, lastsWeeks: 1, packs: [{ name: "Surreal High Protein Chocolate Hazelnut Granola", size: 300, price: 4.00, label: "300g box" }] },
  pepperoni:      { fixed: true, packs: [{ name: "Ocado Sliced Spicy Pepperoni", size: 130, price: 2.35, label: "130g pack" }] },
  // Label says eat once opened; the day after is as far as it goes.
  guacamole:      { fixed: true, life: 7, opened: 1, packs: [{ name: "Holy Moly Guacamole Jalapeño & Red Pepper", size: 150, price: 2.50, label: "150g tub" }] },
  peanut_butter_g:{ fixed: true, lastsWeeks: 2, packs: [{ name: "Pip & Nut Crunchy Peanut Butter", size: 300, price: 3.50, label: "300g jar" }] },
  // Frozen and tinned keep for weeks, so like a cupboard staple they're costed
  // by what's used rather than the whole bag.
  broccoli:       { fixed: true, staple: true, packs: [{ name: "Ocado Frozen Broccoli Florets", size: 1000, price: 1.30, label: "1kg bag" }] },
  spinach:        { fixed: true, staple: true, packs: [{ name: "Ocado Frozen Leaf Spinach", size: 900, price: 1.70, label: "900g bag" }] },
  mango:          { fixed: true, staple: true, packs: [{ name: "Ocado Frozen Mango Chunks", size: 500, price: 3.10, label: "500g bag" }] },
  // An opened tin of beans keeps a couple of days in the fridge, so these
  // are bought per use.
  sweet_potato:   { fixed: true, life: 4, packs: [{ name: "Ocado Diced Sweet Potato", size: 350, price: 1.70, label: "350g pack" }] },
  berries:        { fixed: true, staple: true, packs: [{ name: "Ocado Frozen Strawberries", size: 350, price: 3.10, label: "350g bag" }] },
  blueberries:    { fixed: true, staple: true, packs: [{ name: "Ocado Frozen Blueberries", size: 350, price: 3.10, label: "350g bag" }] },
  olive_oil_g:    { fixed: true, lastsWeeks: 3, packs: [{ name: "Filippo Berio Extra Virgin Olive Oil Spray", size: 200, price: 2.50, regular: 5.00, offerEnds: "2026-12-29", label: "200ml spray" }] },
  peri_rub:       { fixed: true, lastsWeeks: 1.5, packs: [{ name: "Nando's Hot Seasoning Rub", size: 25, price: 1.00, label: "25g sachet" }] },

  milk: { default: 1, packs: [
    { name: "Semi-skimmed milk 2 pint", size: 1136, price: 1.20, label: "2 pint" },
    { name: "Semi-skimmed milk 4 pint", size: 2272, price: 1.75, label: "4 pint" },
  ] },
  // Innocent has been half price for his last four orders; £4.30 is the shelf
  // price, so a week costs about £2 more when the offer ends.
  // Opened, a carton keeps about 3 days (the usual label; not checked).
  coconut_water: { default: 0, opened: 2, packs: [
    { name: "Coconut water 1L (whichever is cheapest or on offer that week)", size: 1000, price: 2.50, label: "1L carton" },
  ] },
  greek_yoghurt: { default: 0, life: 7, packs: [
    { name: "The Estate Dairy 10% Greek Style Natural Yoghurt", size: 1000, price: 4.50, label: "1kg tub" },
    { name: "Odysea Organic Greek Yoghurt 2%", size: 1000, price: 5.00, label: "1kg tub" },
  ] },
  burger_bun: { default: 0, life: 7, freezable: true, packs: [{ name: "Ocado Large Seeded Burger Buns", size: 4, price: 1.00, label: "pack of 4" }] },
  // A different brand each time, £1.00–£1.55. 2–3 weeks a bag.
  pasta: { default: 0, lastsWeeks: 2.5, packs: [{ name: "Rigatoni 500g (any brand)", size: 500, price: 1.28, label: "500g bag" }] },
  rice: { default: 0, packs: [{ name: "Tilda Microwave Fragrant Jasmine Rice", size: 250, price: 1.00, label: "250g pouch" }] },
  // Ocado guarantees 3 days; he finds a loaf lasts about 5. Not marked
  // freezable on purpose: he wants it eaten fresh, not a loaf spread over
  // ten days.
  sourdough: { default: 0, life: 4, packs: [{ name: "Jason's The Great White Sourdough", size: 7, price: 1.90, regular: 2.20, offerEnds: "2026-12-29", label: "450g loaf" }] },
  naan: { default: 0, checked: false, life: 5, freezable: true, packs: [{ name: "Ocado 2 Plain Naans", size: 2, price: 1.45, label: "pack of 2" }] },

  // Sauces: he gets through one every week or two, so bottles are spread
  // over 1.5 weeks. A jar of curry or pasta sauce doesn't keep once opened
  // (3 days is the usual label, not checked against these jars), so those
  // are bought per use.
  tikka_sauce:    { default: 0, opened: 3, packs: [{ name: "Patak's Tikka Masala Curry Sauce", size: 450, price: 2.65, label: "450g jar" }] },
  pasta_sauce:    { default: 0, opened: 3, packs: [{ name: "Dolmio Bolognese Smooth Tomato Sauce", size: 450, price: 2.60, label: "450g jar" }] },
  peri_sauce:     { default: 0, lastsWeeks: 1.5, packs: [{ name: "Nando's Peri-Peri Sauce Medium", size: 500, price: 3.50, regular: 4.50, offerEnds: "2026-12-29", label: "500g bottle" }] },
};
// The engine's extra ingredients: prices and pack sizes from the catalogue, never overriding a product set above.
for (const [id, prod] of Object.entries(extraProducts)) if (!products[id]) products[id] = prod;

/** Plan at shelf prices instead of current offers. Used by the validation
 *  sweep to show the cap still holds when an offer ends. */
export const pricing = { regular: false };

/** Date prices are judged against. Overridable so the sweep can test both sides of an offer. */
export const pricingClock = { today: () => new Date().toISOString().slice(0, 10) };

/** Offer prices lapse on their own: after `offerEnds` the shelf price applies. */
function livePrice(pk) {
  if (pricing.regular) return pk.regular ?? pk.price;
  if (pk.offerEnds && pk.regular != null && pricingClock.today() > pk.offerEnds) return pk.regular;
  return pk.price;
}

/** The product for an ingredient. Anything he has never bought is built from
 *  the old estimate tables, so the whole app prices through one path. */
// productFor sits under every cost the planner computes, thousands of times a week plan, so what it
// returns is cached. The cache is dropped when the pricing mode or the clock function changes, and
// at least every few seconds so an offer lapsing at midnight is picked up.
const productCache = new Map();
let cacheState = { regular: null, clock: null, at: 0 };
export function productFor(id) {
  const now = Date.now();
  if (cacheState.regular !== pricing.regular || cacheState.clock !== pricingClock.today || now - cacheState.at > 5000) {
    productCache.clear();
    cacheState = { regular: pricing.regular, clock: pricingClock.today, at: now };
  }
  if (productCache.has(id)) return productCache.get(id);
  const out = buildProduct(id);
  productCache.set(id, out);
  return out;
}

function buildProduct(id) {
  if (products[id]) {
    const p = { default: 0, ...products[id] };
    return { ...p, packs: p.packs.map((pk) => ({ ...pk, price: livePrice(pk) })) };
  }
  const ing = allIngredients.find((x) => x.id === id);
  if (!ing || id === "whey") return null;
  const pu = purchaseUnits[id];
  const per100 = pricePer100g[id] ?? 0.3;
  const PACK_PRICES = { tortilla: 1.4, pita: 1.1 };
  let pack;
  if (ing.unit === "each") {
    const size = pu?.boxOf || 1;
    pack = { size, price: PACK_PRICES[id] ?? (priceEach[id] ?? 0.3) * size, label: pu?.unit || "each", piece: !pu?.boxOf };
  } else if (pu?.packSize) {
    pack = { size: pu.packSize, price: (per100 * pu.packSize) / 100, label: `${pu.packSize}g pack` };
  } else if (pu?.perUnit) {
    pack = { size: pu.perUnit, price: (per100 * pu.perUnit) / 100, label: pu.size ? `${pu.size} ${pu.unit}` : pu.unit, piece: !pu.size };
  } else {
    pack = { size: 500, price: per100 * 5, label: "500g pack" };
  }
  return { default: 0, estimate: true, staple: Boolean(pu?.bulk), packs: [pack] };
}

/** Bought once and used across weeks (rigatoni, oil spray, peanut butter). */
export function isStaple(id) {
  const p = productFor(id);
  return Boolean(p && (p.lastsWeeks || p.staple));
}

/** Price per gram (or per item, for ingredients counted `each`) of the
 *  product he'd normally pick. */
export function unitPrice(id) {
  const p = productFor(id);
  if (!p) return 0;
  const pk = p.packs[p.default] || p.packs[0];
  return pk.price / pk.size;
}

/** Whole packs to cover `need`, choosing whichever product in the category
 *  does it cheapest — so a week that needs a litre of milk gets the 2 pint,
 *  and anything more gets the 4 pint. Ties go to the default. Weighed things
 *  get 3% slack so 1.31kg of chicken doesn't become a third pack. */
export function choosePacks(id, need) {
  const p = productFor(id);
  if (!p || need <= 0) return null;
  const ing = allIngredients.find((x) => x.id === id);
  const slack = ing?.unit === "each" ? 0 : 0.03;
  let best = null;
  p.packs.forEach((pk, i) => {
    const n = Math.max(1, Math.ceil(need / pk.size - slack));
    const cost = n * pk.price;
    const better = !best || cost < best.cost - 1e-9 || (Math.abs(cost - best.cost) < 1e-9 && i === p.default);
    if (better) best = { pack: pk, n, cost, amount: n * pk.size };
  });
  return best;
}

/** What one week of using `used` of a staple really costs: the pack spread
 *  over the weeks it lasts, or what was eaten, whichever is more. */
/** A frozen pack used half at a time (prawns: a 400g bag, a 200g meal). The rest goes back in the freezer for
 *  next week's meal, so the week is charged its share and not the whole bag. The till still pays the bag. */
export const sharesCost = (id) => Boolean(productFor(id)?.share);

export function stapleWeeklyCost(id, used) {
  const p = productFor(id);
  if (!p || used <= 0) return 0;
  const pk = p.packs[p.default] || p.packs[0];
  const byUse = used * (pk.price / pk.size);
  // Cost is the share used (BUILD_BRIEF section 3). It used to be floored at price / lastsWeeks, which charged
  // 40 g of peanut butter at 1.75 and 6 g of oil spray at 1.67 a week.
  return byUse;
}

/** What `qty` of an ingredient adds to a week's cost: whole packs for fresh
 *  things, usage for staples. Same rule as the grocery list's weeklyCost, so
 *  the planner and the list can't disagree about what something costs. */
export function weekCostOf(id, qty) {
  if (id === "whey" || qty <= 0) return 0;
  if (isStaple(id)) return stapleWeeklyCost(id, qty);
  return choosePacks(id, qty)?.cost || 0;
}

/** True when a meal using `id` on `day` (days since delivery) would be
 *  eating it off. Freezable things are never too late: the list says to
 *  freeze them on delivery instead. */
export function tooLate(id, day) {
  const p = products[id];
  return Boolean(p && p.life !== undefined && !p.freezable && day > p.life);
}

/** How many packs the week needs once opened packs going off is counted.
 *  `uses` is [{day, qty}]. A pack is opened on its first use and anything
 *  more than `opened` days later needs a fresh one, so two jars of tikka
 *  sauce a week apart cost two jars, not one. */
export function packsForFreshness(id, uses) {
  const p = productFor(id);
  if (!p?.opened || !uses.length) return 0;
  const size = (p.packs[p.default] || p.packs[0]).size;
  let packs = 0, openedOn = -Infinity, left = 0;
  [...uses].sort((a, b) => a.day - b.day).forEach(({ day, qty }) => {
    let q = qty;
    if (day - openedOn > p.opened) left = 0;           // what's left has gone off
    while (q > 1e-9) {
      if (left <= 1e-9) { packs++; openedOn = day; left = size; }
      const take = Math.min(q, left); q -= take; left -= take;
    }
  });
  return packs;
}

/** What has to go in the freezer on delivery day: anything freezable that a
 *  meal uses after it would have gone off in the fridge. */
export function toFreeze(id, uses) {
  const p = products[id];
  if (!p?.freezable || p.life === undefined) return null;
  const late = uses.filter((u) => u.day > p.life);
  if (!late.length) return null;
  return { qty: late.reduce((a, u) => a + u.qty, 0), days: [...new Set(late.map((u) => u.dayName))] };
}

export function estimateItemCost(id, qty) {
  if (id === "whey") return 0;
  return unitPrice(id) * qty;
}

// Turn a gram amount into something you can actually measure in a kitchen.
// Nobody weighs out 47g of oats — they use a cup. Nobody weighs cheese slices.
export const kitchenUnits = {
  oats:            { per: 90,  one: "cup", half: true },
  rice:            { per: 185, one: "cup", half: true },
  pasta:           { per: 100, one: "serving", half: true },
  milk:            { per: 240, one: "cup", half: true },
  greek_yoghurt:   { per: 245, one: "cup", half: true },
  coconut_water:   { per: 240, one: "cup", half: true },
  peanut_butter_g: { per: 16,  one: "tbsp" },
  olive_oil_g:     { per: 14,  one: "tbsp" },
  sesame_oil_g:    { per: 14,  one: "tbsp" },
  breadcrumbs:     { per: 108, one: "cup", half: true },
  flour:           { per: 125, one: "cup", half: true },
  cheese:          { per: 20,  one: "slice" },
  feta:            { per: 30,  one: "chunk" },
  banana:          { per: 118, one: "banana" },
  kiwi:            { per: 75,  one: "kiwi" },
  orange:          { per: 140, one: "orange" },
  pineapple:       { per: 165, one: "cup of chunks" },
  grapes:          { per: 150, one: "handful" },
  apple:           { per: 182, one: "apple" },
  avocado:         { per: 150, one: "avocado", half: true },
  cucumber:        { per: 300, one: "cucumber", half: true },
  zucchini:        { per: 200, one: "courgette", half: true },
  peppers:         { per: 160, one: "pepper", half: true },
  sweet_potato:    { per: 250, one: "sweet potato", half: true },
  potato:          { per: 213, one: "potato", half: true },
  berries:         { per: 145, one: "cup", half: true },
  mango:           { per: 165, one: "cup" },
  watermelon:      { per: 152, one: "cup" },
  spinach:         { per: 30,  one: "handful" },
  broccoli:        { per: 91,  one: "cup of florets", half: true },
  asparagus:       { per: 134, one: "bunch", half: true },
  cherry_tomato:   { per: 149, one: "cup", half: true },
  mushroom:        { per: 70,  one: "cup sliced", half: true },
  celery:          { per: 40,  one: "stick" },
  edamame:         { per: 80, one: "handful" },
  chicken_breast:  { per: 175, one: "breast", half: true },
  chicken_thigh:   { per: 100, one: "thigh", half: true },
  salmon:          { per: 120, one: "fillet" },
  prawns:          { per: 200, one: "half pack", half: true },
  steak:           { per: 225, one: "steak", half: true },
  beef_mince_5:    { per: 450, one: "pack", half: true },
  pork_tenderloin: { per: 200, one: "portion", half: true },
};

/** "180g chicken breast" -> "1 breast (180g)". Keeps grams as a secondary hint. */
export function kitchenAmount(id, qty) {
  const ing = allIngredients.find((x) => x.id === id);
  if (!ing) return `${qty}`;
  if (ing.unit === "each") {
    const noun = id === "eggs" ? (qty === 1 ? "egg" : "eggs")
      : id === "tortilla" ? (qty === 1 ? "tortilla" : "tortillas")
      : id === "pita" ? (qty === 1 ? "pita" : "pitas")
      : id === "sourdough" ? (qty === 1 ? "slice of sourdough" : "slices of sourdough")
      : id === "qp_burger" ? (qty === 1 ? "burger" : "burgers")
      : id === "wok_noodles" ? (qty === 1 ? "noodle pouch" : "noodle pouches")
      : /_sachet$/.test(id) ? (qty === 1 ? "sachet" : "sachets")
      : id === "burger_bun" ? (qty === 1 ? "bun" : "buns")
      : id === "naan" ? (qty === 1 ? "naan" : "naans") : "";
    return noun ? `${qty} ${noun}` : `${qty}`;
  }
  if (ing.unit === "scoop") return qty === 1 ? "1 scoop" : `${qty} scoops`;

  const k = kitchenUnits[id];
  if (!k) return `${qty}g`;

  const raw = qty / k.per;
  let count;
  if (k.half) {
    count = Math.round(raw * 2) / 2; // nearest half
    if (count < 0.5) count = 0.5;
  } else {
    count = Math.max(1, Math.round(raw));
  }

  const label = count <= 1 ? k.one : pluralise(k.one); // ½ cup, not ½ cups
  const nice = count === 0.5 ? "½" : Number.isInteger(count) ? String(count) : String(count).replace(".5", "½");
  return `${nice} ${label} (${qty}g)`;
}

function pluralise(word) {
  const map = {
    "cup": "cups", "tbsp": "tbsp", "slice": "slices", "banana": "bananas",
    "apple": "apples", "avocado": "avocados", "cucumber": "cucumbers",
    "courgette": "courgettes", "pepper": "peppers", "sweet potato": "sweet potatoes",
    "potato": "potatoes", "handful": "handfuls", "cup of florets": "cups of florets",
    "bunch": "bunches", "cup sliced": "cups sliced", "stick": "sticks",
    "breast": "breasts", "thigh": "thighs", "fillet": "fillets", "steak": "steaks",
    "pack": "packs", "portion": "portions", "serving": "servings", "chunk": "chunks",
  };
  return map[word] || `${word}s`;
}

/** Macros for a given ingredient quantity — used to show them per line in a recipe. */
export function macrosFor(id, qty) {
  const ing = allIngredients.find((x) => x.id === id);
  if (!ing) return { kcal: 0, protein: 0 };
  const perUnit = ing.unit === "each" || ing.unit === "scoop";
  const f = perUnit ? qty : qty / 100;
  return {
    kcal: Math.round((perUnit ? (ing.kcalPerUnit ?? ing.kcal) : ing.kcal) * f),
    protein: Math.round((perUnit ? (ing.proteinPerUnit ?? ing.protein) : ing.protein) * f),
  };
}
