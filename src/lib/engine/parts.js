// parts.js — the building blocks of a generated meal.
//
// Everything here is plain data. Keys are catalogue keys (docs/v2 catalogue),
// except where `app` names the id the current app already uses, so wiring
// into the planner later is a lookup, not a rewrite.
//
// `g` is the starting portion for one serving. The planner scales the anchor
// items (protein, carb) later to hit the day's targets, as it does today.

// A protein is what the meal is built around. Beans and chickpeas are not
// here on purpose: a chickpea curry has ~12g protein, which fails the 35g a
// main meal needs. They appear as stretchers inside chicken and mince meals.
export const PROTEINS = {
  chicken: { key: "chicken_breast", app: "chicken_breast", name: "chicken", g: 180, hob: "strips", mains: true },
  mince:   { key: "beef_mince_5",   app: "beef_mince_5",   name: "beef mince", g: 180, hob: "mince", mains: true },
  burger:  { key: "beef_burgers",   app: "qp_burger",      name: "beef burger", g: 1, unit: "each", hob: "burger", mains: true },
  egg:     { key: "eggs",           app: "eggs",           name: "eggs", g: 3, unit: "each", hob: "eggs_soft", mains: true },
  yoghurt: { key: "greek_yoghurt",  app: "greek_yoghurt",  name: "Greek yoghurt", g: 150, breakfastOnly: true },
};

export const CARBS = {
  rice:     { key: "rice_pouch", app: "rice", name: "rice", g: 125, hob: null },
  pasta:    { key: "rigatoni",   app: "pasta", name: "rigatoni", g: 110, hob: "pasta" },
  noodles:  { key: "noodles",    app: null,   name: "noodles", g: 150, hob: "stirfry" },
  gnocchi:  { key: "gnocchi",    app: null,   name: "gnocchi", g: 200, hob: "gnocchi" },
  naan:     { key: "naan",       app: "naan", name: "naan", g: 1, unit: "each", hob: "naan" },
  wrap:     { key: "wraps",      app: "tortilla", name: "wraps", g: 2, unit: "each", hob: null },
  sourdough:{ key: "sourdough",  app: "sourdough", name: "sourdough", g: 2, unit: "each", hob: null },
  bun:      { key: "burger_buns",app: "burger_bun", name: "brioche bun", g: 1, unit: "each", hob: "bun" },
  sweetpot: { key: "sweet_potato", app: "sweet_potato", name: "sweet potato", g: 175, hob: null },
  wedges:   { key: "wedges",     app: null,   name: "potato wedges", g: 180, hob: null },
  oats:     { key: "oats",       app: "oats", name: "oats", g: 50, hob: null },
};

export const VEG = {
  broccoli: { key: "broccoli_frozen", app: "broccoli", name: "broccoli", g: 100 },
  spinach:  { key: "spinach_frozen",  app: "spinach",  name: "spinach", g: 80 },
  peas:     { key: "peas_frozen",     app: "peas",     name: "peas", g: 100 },
  peppers:  { key: "peppers_frozen",  app: null,       name: "peppers", g: 100 },
  onions:   { key: "onions_frozen",   app: null,       name: "onions", g: 60 },
  edamame:  { key: "edamame",         app: "edamame",  name: "edamame", g: 80 },
  mixed:    { key: "mixed_veg_frozen",app: null,       name: "mixed veg", g: 100 },
};

// Stretchers add bulk and a little protein to a meal. Never the anchor.
export const STRETCH = {
  kidney: { key: "kidney_beans", app: "kidney_beans", name: "kidney beans", g: 120 },
  black:  { key: "black_beans",  app: null,           name: "black beans", g: 120 },
  chickpea: { key: "chickpeas",  app: "chickpeas",    name: "chickpeas", g: 120 },
};

export const FRUIT = {
  berries: { key: "berries_frozen", app: "berries", name: "strawberry", g: 100 },
  mango:   { key: "mango_frozen",   app: "mango",   name: "mango", g: 100 },
  banana:  { key: "bananas",        app: "banana",  name: "banana", g: 100 },
};

// Catalogue entries whose label is known to be wrong or unusable. The engine
// uses these values for its calorie audit instead of the label.
export const MACRO_OVERRIDE = {
  sweet_potato: { kcal: 86, protein: 1.6 }, // M&S frozen label says 42 kcal: not credible. Check the pack.
  wraps: null, naan: null,
};

// Technique steps shared across meals. {key} is a hob setting (HOB in
// recipes.js). {{slot}} is filled from the meal. These are the only place a
// cooking instruction for a protein is written.
export const COOK = {
  chicken: {
    panfry: "Slice the chicken into strips and fry in a little oil on {strips} for 6-7 minutes, turning, until golden and no pink is left.",
    stirfry: "Cut the chicken into small cubes. Stir-fry in a hot pan on {stirfry} for 5-6 minutes until cooked through.",
    simmer: "Cut the chicken into cubes and brown on {strips} for 4 minutes. It finishes cooking in the sauce.",
    traybake: "Slice the chicken into thick strips, toss in the mix and spread on the tray or dish. Oven 200C, 20-25 minutes, until no pink is left.",
    assembly: "Slice the chicken into thin strips and fry on {strips} for 5-6 minutes until golden and cooked through.",
  },
  mince: {
    panfry: "Brown the mince on {mince} for 5 minutes, breaking it up, until no pink is left. It should be crumbly and a bit crisp at the edges.",
    patty: "Press the mince into two flat patties, thumb a dent in the middle of each. Fry on {burger} for 4 minutes a side until cooked through.",
    stirfry: "Break the mince into a hot pan on {mince} and brown for 5-6 minutes, breaking it up, until no pink is left.",
    simmer: "Brown the mince on {mince} for 5 minutes, breaking it up, until no pink is left.",
    traybake: "Mix the mince into the mix, shape into small balls and set on the tray or dish. Oven 200C, 15-18 minutes, until no pink is left.",
    assembly: "Brown the mince on {mince} for 5 minutes, breaking it up, until no pink is left.",
  },
  burger: {
    panfry: "Fry the burgers on {burger} for 4-5 minutes a side until cooked through.",
    assembly: "Fry the burgers on {burger} for 4-5 minutes a side until cooked through.",
  },
  egg: {
    panfry: "Fry the eggs on {eggs_fry} for 2-3 minutes until the whites are set and the yolks are still soft.",
    stirfry: "Push the veg aside, pour in the beaten eggs and scramble on {stirfry} for 1 minute, then mix through.",
    simmer: "Make wells in the hot sauce, crack in the eggs, lid on, {simmer} for 5-6 minutes until the whites set.",
    traybake: "Crack the eggs into the hot tray for the last 6 minutes of baking.",
    assembly: "Fry the eggs on {eggs_fry} for 2-3 minutes, or scramble them on {eggs_soft}.",
  },
};

export const CARB_STEP = {
  rice: "Microwave the rice pouch for 2 minutes, squeezing it halfway.",
  pasta: "Boil the rigatoni on {pasta} for 10-11 minutes. Keep a mug of the water, then drain.",
  noodles: "Tip the noodles straight in. No boiling needed.",
  gnocchi: "Fry the gnocchi on {gnocchi} for 5 minutes, turning, until crisp and golden.",
  naan: "Warm the naan in a dry pan on {naan}, a minute a side.",
  wrap: "Warm the wraps in a dry pan or microwave for 20 seconds so they fold without cracking.",
  sourdough: "Toast the sourdough.",
  bun: "Toast the cut sides of the bun on {bun}.",
  sweetpot: "Roast the sweet potato on a tray at 200C for 25 minutes from frozen, turning once.",
  wedges: "Roast the wedges on a tray at 200C for 22-25 minutes, turning once.",
  oats: "Stir the oats in.",
};

// Carbs that go on first (they take longest) and carbs that finish last.
export const CARB_EARLY = ["sweetpot", "wedges", "pasta"];

// Where the carb is cooked differently inside a traybake.
export const CARB_STEP_TRAY = {
  sweetpot: "Put the sweet potato on a tray at 200C straight from frozen. It needs about 25 minutes, turning once.",
  wedges: "Put the wedges on a tray at 200C. They need about 22-25 minutes, turning once.",
  gnocchi: "Tip the gnocchi straight from the pack into a baking dish. It bakes with the sauce and doesn't need boiling first.",
};
