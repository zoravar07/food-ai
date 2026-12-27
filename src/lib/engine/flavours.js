// flavours.js — one entry per flavour base. Plain data: edit freely.
//
// A meal exists only if the flavour lists its method, protein and carb under
// `allow`, AND the method (patterns.js) accepts them too. To stop the engine
// making something, delete the line. To allow a new combination, add it here
// and run `npm run meals` to see what it produces.
//
// sauce: [catalogueKey, grams, spoken name]. Grouped by how the method cooks:
//   fry  = pan-fry, stir-fry, assembly
//   pot  = simmer
//   tray = traybake
// A group can be an array, or an object keyed by protein with `_` as default.
//
// names: optional "method.protein" -> dish name, where the generic title would
// read oddly ("Italian beef mince simmer" is really a ragu).
//
// stretch: beans or chickpeas folded in to bulk a dish, keyed by method.

// X(["chicken","mince"],["rice","wrap"]) -> every protein.carb pair listed.
// Use a plain "protein.carb" string for a single pair, so nothing sneaks in.
const X = (ps, cs) => ps.flatMap((p) => cs.map((c) => `${p}.${c}`));

export const FLAVOURS = {
  korean: {
    name: "Korean", label: "Gochujang", cuisine: "korean", rice: "sticky",
    veg: ["broccoli", "peppers", "spinach", "edamame", "mixed"],
    sauce: {
      fry: [["gochujang", 20, "gochujang"], ["soy_sauce", 10, "soy sauce"], ["honey", 8, "honey"], ["sesame_oil", 5, "sesame oil"], ["garlic_frozen", 5, "garlic"]],
      pot: [["gochujang", 25, "gochujang"], ["soy_sauce", 8, "soy sauce"], ["honey", 6, "honey"], ["garlic_frozen", 5, "garlic"]],
      tray: [["gochujang", 25, "gochujang"], ["soy_sauce", 8, "soy sauce"], ["honey", 8, "honey"], ["sesame_oil", 4, "sesame oil"]],
    },
    sauceStep: {
      fry: "Stir the gochujang, soy sauce, honey, sesame oil and garlic together with 3 tbsp of water. Pour it in and toss for a minute until glossy.",
      pot: "Stir the gochujang, soy sauce, honey and garlic into 150ml of water and bring to a bubble on {simmer}. Add the protein and simmer for 6-8 minutes until thick and sticky.",
      tray: "Mix the gochujang, soy sauce, honey and sesame oil, and coat everything on the tray before it goes in.",
    },
    names: { "simmer.chicken": "gochujang chicken stew", "simmer.mince": "gochujang beef stew", "stirfry.egg.rice": "gochujang egg-fried rice!", "stirfry.egg.noodles": "gochujang egg noodles!" },
    allow: {
      stirfry:  X(["chicken", "mince", "egg"], ["rice", "noodles"]),
      traybake: X(["chicken"], ["sweetpot", "wedges"]),
      assembly: X(["chicken", "mince"], ["wrap"]),
      simmer:   [...X(["chicken", "mince"], ["gnocchi"]), "chicken.rice"],
    },
  },

  thai: {
    name: "Thai", label: "Thai", cuisine: "thai", rice: "jasmine",
    veg: ["peppers", "broccoli", "peas", "edamame", "mixed", "spinach"],
    sauce: {
      fry: [["sweet_chilli", 20, "sweet chilli sauce"], ["fish_sauce", 8, "fish sauce"], ["soy_sauce", 8, "soy sauce"], ["lime_juice", 10, "lime juice"], ["garlic_frozen", 5, "garlic"]],
      pot: {
        chicken: [["green_curry_paste", 40, "green curry paste"], ["coconut_milk", 165, "coconut milk"], ["fish_sauce", 6, "fish sauce"], ["lime_juice", 8, "lime juice"]],
        _:       [["red_curry_paste", 40, "red curry paste"], ["coconut_milk", 165, "coconut milk"], ["fish_sauce", 6, "fish sauce"], ["lime_juice", 8, "lime juice"]],
      },
    },
    sauceStep: {
      fry: "Mix the sweet chilli, fish sauce, soy sauce, lime juice and garlic with a splash of water. Pour it in and toss for a minute until it coats everything.",
      pot: "Fry the curry paste on {simmer} for 1 minute until it smells strong, then stir in the coconut milk, fish sauce and lime juice and bring to a gentle bubble.",
    },
    names: { "simmer.chicken": "Thai green chicken curry", "simmer.mince": "Thai red beef curry", "stirfry.egg.rice": "Thai egg-fried rice!", "stirfry.egg.noodles": "Thai egg noodles!" },
    allow: {
      simmer:   X(["chicken", "mince"], ["rice", "noodles", "sweetpot"]),
      stirfry:  X(["chicken", "mince", "egg"], ["rice", "noodles"]),
      assembly: X(["chicken", "mince"], ["wrap"]),
    },
  },

  mexican: {
    name: "Mexican", label: "Chipotle", cuisine: "mexican", rice: "jasmine",
    veg: ["peppers", "onions", "spinach", "broccoli", "peas"],
    sauce: {
      fry: [["fajita_seasoning", 8, "fajita seasoning"], ["chipotle_paste", 8, "chipotle paste"], ["lime_juice", 8, "lime juice"], ["guacamole", 40, "guacamole"]],
      pot: [["chopped_tomatoes", 200, "chopped tomatoes"], ["chipotle_paste", 10, "chipotle paste"], ["cumin", 2, "cumin"], ["smoked_paprika", 2, "smoked paprika"], ["garlic_frozen", 5, "garlic"]],
      tray: [["fajita_seasoning", 10, "fajita seasoning"], ["lime_juice", 8, "lime juice"], ["guacamole", 40, "guacamole"]],
    },
    sauceStep: {
      fry: "Stir the fajita seasoning and chipotle paste into the lime juice with a splash of water. Add to the pan for the last 2 minutes and toss to coat.",
      pot: "Stir in the chopped tomatoes, chipotle, cumin, smoked paprika and garlic. Simmer on {simmer} for 12-15 minutes, stirring now and then, until it thickens.",
      tray: "Toss everything with the fajita seasoning and lime juice before it goes in.",
    },
    stretch: { simmer: "kidney", assembly: "black", panfry: "black" },
    names: { "simmer.mince": "beef & bean chilli", "simmer.chicken": "chipotle chicken chilli", "assembly.egg.wrap": "chipotle egg burrito!", "assembly.egg.rice": "chipotle egg & bean rice bowl!", "panfry.egg": "chipotle egg hash", "simmer.egg": "chipotle eggs in tomato", "assembly.chicken.wrap": "chipotle chicken burrito!", "assembly.chicken.rice": "chipotle chicken burrito bowl!", "assembly.mince.wrap": "chipotle beef burrito!", "assembly.mince.rice": "chipotle beef burrito bowl!" },
    allow: {
      panfry:   X(["mince", "egg"], ["wedges", "sweetpot"]),
      traybake: X(["chicken"], ["sweetpot", "wedges"]),
      assembly: [...X(["chicken", "mince"], ["rice", "wrap"]), "egg.rice"],
      simmer:   [...X(["mince", "chicken"], ["rice", "sweetpot", "pasta"]), "mince.wedges", "chicken.wedges", "egg.sourdough"],
    },
  },

  indian: {
    name: "Indian", label: "Tikka", cuisine: "indian", rice: "jasmine",
    sauceFirst: ["fry"],
    veg: ["spinach", "peas", "peppers", "onions", "broccoli"],
    sauce: {
      fry: [["tikka_paste", 35, "tikka paste"], ["greek_yoghurt", 50, "Greek yoghurt"], ["garam_masala", 2, "garam masala"], ["lemon_juice", 8, "lemon juice"]],
      pot: [["tikka_paste", 35, "tikka paste"], ["chopped_tomatoes", 150, "chopped tomatoes"], ["greek_yoghurt", 40, "Greek yoghurt"], ["garam_masala", 2, "garam masala"], ["garlic_frozen", 5, "garlic"]],
      tray: [["tikka_paste", 35, "tikka paste"], ["greek_yoghurt", 60, "Greek yoghurt"], ["lemon_juice", 8, "lemon juice"], ["cumin", 2, "cumin"]],
    },
    sauceStep: {
      fry: "Stir the tikka paste, yoghurt, garam masala and lemon juice together. Coat the protein in half of it and leave it while the pan heats, or 10 minutes if you have it. Keep the rest as a sauce for the end.",
      pot: "Fry the tikka paste and garlic on {simmer} for a minute, then add the chopped tomatoes with a splash of water and simmer for 8 minutes.",
      tray: "Stir the tikka paste, yoghurt, lemon juice and cumin together and coat everything on the tray.",
    },
    stretch: { simmer: "chickpea" },
    finishStep: { pot: "Take the pan off the heat and stir in the yoghurt and garam masala, so the yoghurt doesn't split." },
    names: { "simmer.chicken": "chicken tikka masala", "simmer.mince": "keema curry", "simmer.egg": "egg curry", "assembly.mince": "keema", "assembly.chicken": "chicken tikka", "assembly.egg": "masala egg", "traybake.chicken": "tandoori-style chicken" },
    allow: {
      simmer:   [...X(["chicken"], ["rice", "naan", "sweetpot"]), ...X(["mince"], ["rice", "naan", "sweetpot"]), ...X(["egg"], ["rice", "naan"])],
      panfry:   X(["chicken"], ["rice", "naan"]),
      traybake: X(["chicken"], ["sweetpot"]),
      assembly: [...X(["chicken"], ["wrap"]), ...X(["mince", "egg"], ["wrap", "naan"])],
    },
  },

  italian: {
    name: "Italian", label: "Tomato & garlic", cuisine: "italian", rice: null,
    veg: ["spinach", "peppers", "peas", "broccoli", "onions"],
    sauce: {
      fry: [["pesto", 30, "pesto"], ["mozzarella", 40, "mozzarella"], ["lemon_juice", 6, "lemon juice"]],
      pot: [["chopped_tomatoes", 250, "chopped tomatoes"], ["garlic_frozen", 6, "garlic"], ["oregano", 1, "oregano"], ["black_pepper", 1, "black pepper"]],
      tray: [["chopped_tomatoes", 200, "chopped tomatoes"], ["garlic_frozen", 6, "garlic"], ["oregano", 1, "oregano"], ["mozzarella", 50, "mozzarella"]],
    },
    sauceStep: {
      fry: "Loosen the pesto with a spoon of water, stir it through, and tear the mozzarella over at the end.",
      pot: "Add the garlic, oregano and chopped tomatoes, and simmer on {simmer} for 12-15 minutes until it thickens and clings to a spoon.",
      tray: "Spread the chopped tomatoes, garlic and oregano over the base, add the rest, and tear the mozzarella over the top.",
    },
    pizzaStep: "Lay the naan on a baking tray and spread with the chopped tomatoes, garlic and oregano. Top with the cooked protein, the veg and the mozzarella. Oven 220C for 8-10 minutes until the edges crisp.",
    names: { "simmer.mince": "beef ragu", "simmer.egg": "eggs in tomato sauce", "simmer.chicken": "tomato chicken", "panfry.egg": "pesto & mozzarella eggs", "assembly.egg": "pesto egg", "assembly.chicken": "pesto chicken", "traybake.chicken": "chicken & mozzarella", "traybake.mince": "beef & mozzarella" },
    allow: {
      simmer:   [...X(["chicken", "mince"], ["pasta", "gnocchi"]), "egg.sourdough"],
      panfry:   ["egg.sourdough"],
      traybake: X(["chicken", "mince"], ["gnocchi", "naan"]),
      assembly: ["chicken.sourdough", "chicken.wrap", "chicken.naan"],
    },
  },

  japanese: {
    name: "Japanese", label: "Teriyaki", cuisine: "japanese", rice: "sticky",
    veg: ["broccoli", "edamame", "peas", "spinach", "mixed"],
    sauce: {
      fry: [["teriyaki", 30, "teriyaki sauce"], ["soy_sauce", 6, "soy sauce"], ["mirin", 8, "mirin"], ["sesame_oil", 4, "sesame oil"]],
      pot: [["teriyaki", 35, "teriyaki sauce"], ["soy_sauce", 6, "soy sauce"], ["mirin", 8, "mirin"]],
      tray: [["teriyaki", 35, "teriyaki sauce"], ["soy_sauce", 6, "soy sauce"], ["sesame_oil", 4, "sesame oil"]],
    },
    sauceStep: {
      fry: "Mix the teriyaki, soy sauce, mirin and sesame oil. Pour in for the last 2 minutes on {glaze} and turn the protein until it's lacquered.",
      pot: "Add the teriyaki, soy sauce and mirin with 100ml of water and simmer on {simmer} for 5 minutes until glossy.",
      tray: "Mix the teriyaki, soy sauce and sesame oil and coat everything on the tray before it goes in, saving a spoon to brush over at the end.",
    },
    names: { "panfry.mince": "teriyaki beef", "panfry.egg": "teriyaki glazed eggs", "simmer.mince": "teriyaki beef gyudon", "simmer.egg": "teriyaki egg donburi", "traybake.chicken": "teriyaki chicken",  "stirfry.mince": "teriyaki beef", "stirfry.egg.noodles": "teriyaki egg noodles!" },
    allow: {
      panfry:   X(["chicken", "mince", "egg"], ["rice"]),
      stirfry:  X(["chicken", "mince", "egg"], ["noodles"]),
      assembly: ["chicken.wrap"],
      simmer:   ["mince.rice", "egg.rice"],
      traybake: ["chicken.sweetpot"],
    },
  },

  chinese: {
    name: "Chinese", label: "Hoisin", cuisine: "chinese", rice: "jasmine",
    veg: ["peppers", "broccoli", "peas", "onions", "mixed"],
    sauce: {
      fry: [["hoisin", 20, "hoisin"], ["soy_sauce", 10, "soy sauce"], ["oyster_sauce", 10, "oyster sauce"], ["garlic_frozen", 5, "garlic"], ["cornflour", 3, "cornflour"]],
      pot: [["sweet_chilli", 40, "sweet chilli sauce"], ["soy_sauce", 10, "soy sauce"], ["cornflour", 4, "cornflour"], ["garlic_frozen", 5, "garlic"]],
    },
    sauceStep: {
      fry: "Mix the hoisin, soy sauce, oyster sauce, garlic and cornflour with 4 tbsp of water. Pour it in and stir for a minute until it thickens and shines.",
      pot: "Stir the sweet chilli, soy sauce, garlic and cornflour into 100ml of water. Pour in and stir on {simmer} for 2-3 minutes until sticky.",
    },
    names: { "stirfry.egg.rice": "egg-fried rice!", "stirfry.egg.noodles": "egg-fried noodles!", "simmer.chicken": "sweet chilli chicken", "simmer.mince": "sweet chilli beef", "assembly.chicken": "hoisin chicken", "assembly.mince": "hoisin beef", "panfry.mince": "hoisin beef" },
    allow: {
      stirfry:  X(["chicken", "mince", "egg"], ["rice", "noodles"]),
      assembly: X(["chicken", "mince"], ["wrap"]),
      simmer:   ["chicken.rice", "chicken.noodles", "mince.rice"],
    },
  },

  middle_eastern: {
    name: "Middle Eastern", label: "Harissa", cuisine: "middle eastern", rice: "jasmine",
    sauceFirst: ["fry"],
    veg: ["peppers", "spinach", "onions", "broccoli", "peas"],
    sauce: {
      fry: [["harissa", 15, "harissa"], ["tahini", 15, "tahini"], ["greek_yoghurt", 50, "Greek yoghurt"], ["lemon_juice", 10, "lemon juice"], ["cumin", 2, "cumin"]],
      pot: [["harissa", 20, "harissa"], ["chopped_tomatoes", 250, "chopped tomatoes"], ["cumin", 2, "cumin"], ["garlic_frozen", 5, "garlic"]],
      tray: [["harissa", 20, "harissa"], ["greek_yoghurt", 60, "Greek yoghurt"], ["lemon_juice", 10, "lemon juice"], ["cumin", 2, "cumin"]],
    },
    sauceStep: {
      fry: "Rub the harissa and cumin into the protein. Stir the tahini, yoghurt and lemon juice into a drizzle with a splash of water, and keep it for the end.",
      pot: "Fry the harissa, cumin and garlic for 30 seconds on {simmer}, pour in the chopped tomatoes, and simmer for 10 minutes until it reduces.",
      tray: "Mix the harissa, yoghurt, lemon juice and cumin, and coat everything on the tray.",
    },
    stretch: { simmer: "chickpea", traybake: "chickpea" },
    names: { "simmer.egg": "harissa shakshuka", "simmer.chicken": "harissa chicken stew", "simmer.mince": "harissa beef stew", "traybake.mince": "harissa kofta", "assembly.mince": "harissa kofta", "panfry.egg": "harissa egg hash", "assembly.egg": "harissa eggs with tahini yoghurt" },
    allow: {
      traybake: X(["chicken", "mince"], ["sweetpot", "wedges"]),
      panfry:   ["chicken.rice", "egg.sweetpot"],
      simmer:   ["egg.sourdough", "chicken.rice", "chicken.gnocchi", "chicken.sourdough", "mince.rice"],
      assembly: [...X(["chicken"], ["wrap", "naan"]), ...X(["mince"], ["wrap", "rice", "naan"])],
    },
  },

  greek: {
    patty: true,
    name: "Greek", label: "Lemon & oregano", cuisine: "greek", rice: "jasmine",
    sauceFirst: ["fry"],
    veg: ["peppers", "onions", "spinach", "peas", "broccoli"],
    sauce: {
      fry: [["greek_yoghurt", 70, "Greek yoghurt"], ["lemon_juice", 12, "lemon juice"], ["oregano", 1, "oregano"], ["garlic_frozen", 5, "garlic"]],
      pot: [["chopped_tomatoes", 250, "chopped tomatoes"], ["oregano", 2, "oregano"], ["garlic_frozen", 6, "garlic"], ["lemon_juice", 10, "lemon juice"]],
      tray: [["lemon_juice", 15, "lemon juice"], ["oregano", 2, "oregano"], ["garlic_frozen", 6, "garlic"], ["greek_yoghurt", 60, "Greek yoghurt"]],
    },
    sauceStep: {
      pot: "Soften the garlic and oregano on {simmer}, add the chopped tomatoes and lemon juice, and simmer for 12 minutes until rich, then add the protein back to warm through.",
      fry: "Stir the garlic and a pinch of oregano into the yoghurt with the lemon juice. Coat the protein in half of it, 10 minutes if you have it, and keep the rest as a cool sauce.",
      tray: "Coat everything on the tray in the lemon juice, oregano and garlic, and serve with the yoghurt spooned alongside.",
    },
    names: { "panfry.mince": "Greek meatballs", "assembly.chicken": "chicken souvlaki", "assembly.mince": "gyros-style beef", "assembly.egg": "garlic yoghurt eggs", "traybake.mince": "Greek beef", "traybake.chicken": "lemon & oregano chicken", "simmer.mince": "Greek beef & tomato stew", "simmer.chicken": "Greek lemon chicken stew" },
    allow: {
      traybake: X(["chicken", "mince"], ["sweetpot", "wedges"]),
      panfry:   X(["chicken", "mince"], ["rice"]),
      assembly: ["chicken.wrap", "mince.wrap", "chicken.sourdough", "egg.sourdough"],
      simmer:   ["mince.rice", "mince.pasta", "chicken.rice"],
    },
  },

  american: {
    patty: true,
    name: "American", label: "Cheese & smoked paprika", cuisine: "american", rice: null,
    veg: ["peas", "broccoli", "peppers", "onions", "spinach"],
    sauce: {
      fry: [["cheddar_light", 30, "cheddar"], ["light_mayo", 15, "light mayo"], ["smoked_paprika", 2, "smoked paprika"]],
      tray: [["cheddar_light", 40, "cheddar"], ["smoked_paprika", 2, "smoked paprika"], ["onion_granules", 2, "onion granules"]],
      pot: [["chopped_tomatoes", 200, "chopped tomatoes"], ["cheddar_light", 40, "cheddar"], ["smoked_paprika", 2, "smoked paprika"], ["onion_granules", 2, "onion granules"]],
    },
    sauceStep: {
      fry: "Season with the smoked paprika. Lay the cheddar on in the last minute and cover the pan so it melts. Stir the mayo into a spoon of water for a loose sauce.",
      pot: "Stir the chopped tomatoes, smoked paprika and onion granules into the pan and simmer on {simmer} for 10 minutes. Take off the heat and stir the cheddar through until melted.",
      tray: "Dust everything with the smoked paprika and onion granules, and scatter the cheddar over for the last 5 minutes.",
    },
    names: { "panfry.burger": "burger", "panfry.chicken": "chicken melt", "panfry.mince": "cheeseburger", "assembly.chicken": "chicken melt", "assembly.egg": "egg & cheese", "traybake.mince": "loaded cheeseburger", "simmer.mince.pasta": "cheeseburger pasta!", "simmer.chicken.pasta": "cheesy chicken pasta!" },
    // burger+bun and burger+sweet potato are the hand-written classics (burger_peas, burgers_wedges).
    allow: {
      panfry:   [...X(["burger"], ["wedges", "wrap"]), ...X(["chicken"], ["bun", "wedges"]), ...X(["mince"], ["bun", "wrap"])],
      assembly: [...X(["chicken"], ["sourdough", "wrap"]), ...X(["egg"], ["bun", "sourdough"])],
      traybake: ["mince.wedges"],
      simmer:   ["mince.pasta", "chicken.pasta"],
    },
  },

  peri: {
    name: "Peri-peri", label: "Peri-peri", cuisine: "portuguese", rice: "jasmine",
    veg: ["broccoli", "peppers", "peas", "spinach", "onions"],
    sauce: {
      fry: [["peri_peri", 30, "peri-peri sauce"], ["lemon_juice", 8, "lemon juice"], ["garlic_frozen", 5, "garlic"]],
      pot: [["peri_peri", 60, "peri-peri sauce"], ["chopped_tomatoes", 150, "chopped tomatoes"], ["garlic_frozen", 5, "garlic"]],
      tray: [["peri_peri", 35, "peri-peri sauce"], ["lemon_juice", 8, "lemon juice"], ["garlic_frozen", 5, "garlic"]],
    },
    sauceStep: {
      fry: "Mix the peri-peri sauce with the lemon juice and garlic. Baste the protein for the last 2 minutes so it caramelises, and keep some to spoon over.",
      pot: "Stir the peri-peri, chopped tomatoes and garlic together and simmer on {simmer} for 8-10 minutes until thick.",
      tray: "Mix the peri-peri sauce, lemon juice and garlic and coat everything on the tray before it goes in.",
    },
    names: { "simmer.chicken.pasta": "peri-peri chicken pasta!", "simmer.chicken.rice": "peri-peri chicken stew", "panfry.burger": "peri-peri burger" },
    allow: {
      panfry:   [...X(["chicken"], ["rice", "bun"]), "burger.bun"],
      traybake: X(["chicken"], ["sweetpot", "wedges"]),
      assembly: X(["chicken"], ["wrap", "sourdough", "naan"]),
      simmer:   ["chicken.pasta", "chicken.rice"],
    },
  },
};

// Breakfast has no flavour base: it is its own family. Fruit is the thing that
// changes, so it is listed as a variant and reported separately from the count.
export const BREAKFAST = {
  name: "Breakfast", cuisine: "simple",
  fruit: ["berries", "mango", "banana"],
};
