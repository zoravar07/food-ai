// patterns.js — one entry per cooking method.
//
// A method says which proteins and carbs it can work with at all, which meal
// slots it suits, how long it takes, and the order of the recipe steps. The
// words in each step come from parts.js (cooking a protein, preparing a
// carb) and flavours.js (the sauce step), so a gochujang chicken stir-fry and
// a hoisin beef stir-fry share their steps and only the sauce text changes.
//
// Step tokens:  @carb @protein @veg @stretch @sauce @serve
// Hob settings: {key} resolves through HOB in recipes.js (see EXTRA_HOB below).

export const METHODS = {
  panfry:   { name: "Pan-fry",  group: "fry",  slots: ["lunch", "dinner"], time: 15,
    protein: ["chicken", "mince", "burger", "egg"],
    carb: ["rice", "gnocchi", "sourdough", "bun", "sweetpot", "wedges", "wrap", "noodles", "pasta"],
    steps: ["@carbEarly", "@protein", "@veg", "@sauce", "@carbLate", "@serve"],
    form: { rice: "with rice", sweetpot: "with sweet potato", wedges: "with wedges", bun: "in a brioche bun", wrap: "in a wrap", sourdough: "on sourdough", gnocchi: "with crisp gnocchi", _: "" } },
  stirfry:  { name: "Stir-fry", group: "fry",  slots: ["lunch", "dinner"], time: 15,
    protein: ["chicken", "mince", "egg"], carb: ["rice", "noodles"],
    steps: ["@protein", "@veg", "@sauce", "@carbLate", "@serve"],
    form: { rice: "stir-fry with rice", noodles: "noodle stir-fry", _: "stir-fry" } },
  simmer:   { name: "One-pot",  group: "pot",  slots: ["dinner"], time: 22,
    protein: ["chicken", "mince", "egg"], carb: ["rice", "naan", "pasta", "gnocchi", "noodles", "sweetpot", "wedges", "sourdough"],
    steps: ["@carbEarly", "@protein", "@sauce", "@veg", "@stretch", "@finish", "@carbLate", "@serve"],
    form: { rice: "with rice", naan: "with naan", pasta: "with rigatoni", gnocchi: "with gnocchi", noodles: "with noodles", sweetpot: "with sweet potato", wedges: "with wedges", sourdough: "with sourdough", _: "" } },
  traybake: { name: "Traybake", group: "tray", slots: ["dinner"], time: 28,
    protein: ["chicken", "mince"], carb: ["sweetpot", "wedges", "gnocchi", "naan"],
    steps: ["@carbTray", "@sauce", "@protein", "@veg", "@serve"],
    form: { sweetpot: "traybake with sweet potato", wedges: "traybake with wedges", gnocchi: "gnocchi bake", naan: "naan pizza", _: "traybake" } },
  assembly: { name: "Assembly", group: "fry",  slots: ["lunch", "dinner"], time: 12,
    protein: ["chicken", "mince", "egg"], carb: ["wrap", "sourdough", "bun", "naan"],
    steps: ["@carbEarly", "@protein", "@veg", "@sauce", "@carbLate", "@serve"],
    form: { wrap: "wrap", sourdough: "on sourdough", bun: "in a bun", naan: "naan wrap", _: "bowl" } },
};

// Methods that need the carb to be a *specific* shape. A pair outside this
// table is allowed only if the flavour lists it. Anything here is refused
// everywhere, as a second net behind the flavour tables.
export const NEVER_PAIR = [
  ["burger", "rice"], ["burger", "pasta"], ["burger", "noodles"], ["burger", "gnocchi"], ["burger", "naan"],
  ["egg", "pasta"], ["egg", "gnocchi"],
  ["mince", "sourdough"],
  ["chicken", "oats"], ["mince", "oats"], ["egg", "oats"], ["burger", "oats"],
];

// How the finished dish is put together, by carb.
export const SERVE = {
  rice: "Spoon over the rice and serve.",
  pasta: "Toss with the drained rigatoni, loosening with the pasta water, and serve.",
  noodles: "Toss everything through the noodles and serve.",
  gnocchi: "Fold everything through the gnocchi and serve.",
  naan: "Serve with the naan on the side for scooping.",
  wrap: "Spread down the middle of a wrap, fold the bottom up, roll tightly and cut in half.",
  sourdough: "Pile onto the toast and eat straight away.",
  bun: "Build it in the toasted bun while everything is hot.",
  sweetpot: "Serve with the sweet potato on the side.",
  wedges: "Serve with the wedges on the side.",
};

// Served from the oven.
export const SERVE_TRAY = {
  sweetpot: "Serve straight from the tray.",
  wedges: "Serve straight from the tray.",
  gnocchi: "Serve from the dish while it is bubbling.",
};

// Vegetables: how they are cooked depends on the method, not the vegetable.
export const VEG_STEP = {
  panfry: "Microwave the {{veg}} for 3 minutes and drain.",
  stirfry: "Add the {{veg}} straight from frozen for the last 3 minutes, tossing.",
  simmer: "Stir in the {{veg}} straight from frozen for the last 5 minutes.",
  traybake: "Add the {{veg}} to the tray, frozen, for the last 12 minutes.",
  assembly: "Microwave the {{veg}} for 3 minutes and drain.",
};
export const SPINACH_NOTE = "Frozen spinach: cook the water out on {spinach} first, then press it dry.";

// Hob keys the engine uses that recipes.js's HOB does not have yet. These
// merge into HOB when the engine is wired into the planner.
export const EXTRA_HOB = {
  gnocchi: { label: "Crisping gnocchi in a pan", level: 6 },
};

// ---- Breakfast ------------------------------------------------------------
// Own family: no flavour base. `fruit` is a variant, not part of the count.
// Smoothies are written for a USB bottle blender: ~400ml total, liquid first,
// frozen fruit in small pieces, short pulses, granola on the side.
export const BREAKFAST_METHODS = {
  assembly: [
    { id: "eggs_toast", protein: "egg", carb: "sourdough", time: 8,
      items: [["eggs", 3], ["sourdough", 2], ["spinach_frozen", 80], ["milk", 30]],
      steps: ["Cook the spinach on {spinach} until the water has gone, then press it dry.", "Beat the eggs with the milk and scramble on {eggs_soft}, stirring, until just set.", "Toast the sourdough and pile the eggs and spinach on top."],
      name: "Scrambled eggs & spinach on sourdough" },
    { id: "egg_burrito", protein: "egg", carb: "wrap", time: 8,
      items: [["eggs", 3], ["wraps", 1], ["spinach_frozen", 60], ["cheddar_light", 25]],
      steps: ["Cook the spinach on {spinach} until the water has gone, then press it dry.", "Beat the eggs and scramble on {eggs_soft}, stirring, until just set. Fold in the spinach and the cheddar.", "Warm the wrap for 20 seconds, spoon the eggs down the middle, fold in the ends and roll."],
      name: "Egg, spinach & cheddar breakfast wrap" },
    { id: "yoghurt_oats", protein: "yoghurt", carb: "oats", time: 3, fruitBased: true,
      items: [["greek_yoghurt", 150], ["oats", 40], ["milk", 100], ["peanut_butter", 12]],
      steps: ["Stir the oats and milk into the yoghurt. Leave 2-3 minutes so the oats soften, or leave it overnight.", "Top with {{fruit}}. If frozen, microwave 30 seconds first and tip the juice in too.", "Add the peanut butter."],
      name: "Yoghurt & oats" },
    { id: "yoghurt_toast", protein: "yoghurt", carb: "sourdough", time: 4, fruitBased: true,
      items: [["greek_yoghurt", 150], ["sourdough", 2], ["peanut_butter", 20], ["honey", 6]],
      steps: ["Toast the sourdough and spread with the peanut butter.", "Spoon the yoghurt into a bowl.", "Top with {{fruit}}.", "Drizzle the honey over the toast."],
      name: "Peanut butter toast & yoghurt" },
    { id: "yoghurt_granola", protein: "yoghurt", carb: "granola", time: 2, fruitBased: true,
      items: [["greek_yoghurt", 130], ["protein_granola", 45], ["milk", 100]],
      steps: ["Spoon the yoghurt into a bowl.", "Top with {{fruit}}.", "Add the granola last so it stays crisp, and pour the milk around the side."],
      name: "Granola & yoghurt" },
  ],
  panfry: [
    { id: "oat_pancakes", protein: "egg", carb: "oats", time: 10, fruitBased: true,
      items: [["oats", 50], ["eggs", 2], ["greek_yoghurt", 80], ["milk", 60], ["olive_oil_spray", 2]],
      steps: ["Stir the oats, eggs, yoghurt and milk together into a thick batter. Leave it 2 minutes so the oats soften.", "Fry spoonfuls on {eggs_fry} for 2 minutes a side until golden, in two batches so they don't merge.", "Top with {{fruit}}."],
      name: "Oat & egg pancakes" },
  ],
  blend: [
    { id: "smoothie_plain", protein: "yoghurt", carb: "none", time: 4, fruitBased: true,
      items: [["milk", 180], ["greek_yoghurt", 90], ["peanut_butter", 15]], side: [["protein_granola", 35]],
      name: "{fruit} smoothie" },
    { id: "smoothie_oats", protein: "yoghurt", carb: "oats", time: 4, fruitBased: true,
      items: [["milk", 170], ["greek_yoghurt", 90], ["oats", 20], ["peanut_butter", 12]], side: [["protein_granola", 35]],
      name: "{fruit} oat smoothie" },
  ],
};

export const SMOOTHIE_STEPS = [
  "Pour the milk into the bottle first, so the blades catch it. Maximum fill line is about 400ml in total, so don't be tempted to add more.",
  "Add the yoghurt, then {{fruit}} on top. Frozen fruit goes in small pieces, or give it 5-10 minutes out of the freezer first: whole frozen chunks stall a small motor.",
  "{{extra}}",
  "Blend in 3-4 short pulses, shaking the bottle between each. Hold it once more for 10 seconds at the end.",
  "Have the granola on the side as a topping or a bowl: it does not go in the bottle. Rinse the bottle straight away.",
];
