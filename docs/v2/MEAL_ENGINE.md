# Meal engine

The engine builds meals from parts. It is not wired into the planner yet.
Run `npm run meals` to see what it makes.

## What the command prints

- How many combinations were tried and how many the rules allowed
- The distinct meal count, split by flavour, method, protein, carb and slot
- An audit that fails loudly (exit code 1) if any rule is broken
- 20 random samples. `SEED=123 npm run meals` repeats a sample, `-- --steps` prints the recipes, `-- --all` lists every meal

## Where the rules live

| File | What it holds |
|---|---|
| `src/lib/engine/flavours.js` | One entry per flavour: sauce items, sauce steps, dish names, and the exact `protein.carb` pairs each method may make |
| `src/lib/engine/patterns.js` | One entry per method (pan-fry, stir-fry, one-pot, traybake, assembly), the order of its steps, and the breakfast and smoothie recipes |
| `src/lib/engine/parts.js` | Proteins, carbs, veg, portions, and the one place each protein's cooking step is written |
| `src/lib/engine/generate.js` | Combines the three. Holds no cooking knowledge |
| `scripts/meals.mjs` | The count, the samples and the audit |

## How to change what gets made

- To stop a meal, delete its `protein.carb` entry in the flavour's `allow` list.
- To allow one, add the pair. A pair also needs the method to accept the protein and carb (`patterns.js`) and must not appear in `NEVER_PAIR`.
- Dish names come from `names`. A name ending in `!` is used as written. Otherwise the method adds the carb ("with rice", "wrap").

## What counts as distinct

Method + flavour + protein + carb. The vegetable rotates inside a meal and doesn't change the count. Breakfast fruit variants (strawberry, mango, banana) are emitted but counted once.

## What the audit checks

It is written separately from the rules, so a mistake in the rules can't hide itself: forbidden ingredient pairs (Asian sauces with sourdough, fruit with savoury bases, two sauce families in one meal), exactly one main carb, every ingredient in the catalogue, no corn, every hob key real, sauce items belonging to their own flavour, time and calorie bounds, a 400ml limit on smoothies, no granola blended, and one dish per flavour, protein and carb in the fry family.

## Not done yet

- Meals use catalogue keys. 38 of them (sauces, spices, noodles, gnocchi) aren't in `foodDatabase.js`, so the planner can't buy them until section 5 adds them. `npm run meals` lists them.
- `gnocchi` needs adding to `HOB` in `recipes.js`.
- Rice is still `rice_pouch`, the M&S basmati pick. The decision is jasmine and sticky only, so the pick changes in section 5.
- Whole-pack use, shelf-life order and flavours per week belong to the planner (section 5).
