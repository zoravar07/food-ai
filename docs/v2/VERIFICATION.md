# Catalogue verification, 27 Dec 2026

Every pick's Ocado product page was read (78 pages). Macros, list price, offer, Ocado's guaranteed life and freezing now come from the page. `parse_nutrition.py` does the reading, `build_catalogue.py` merges it, `export_js.py` writes `src/lib/catalogue.js`.

- **68 of 78** macros confirmed from the pack label.
- **10 not confirmable**: Ocado prints no nutrition table for these spices, so they keep the estimate (`macros_source: estimate_unverified`): cumin, chilli_flakes, chilli_powder, turmeric, ground_coriander, garlic_granules, onion_granules, oregano, black_pepper, smoked_paprika. At 1 to 2g a serving they cannot move a day.

## Macros that were wrong (more than 8% or 1.5g protein)

| Item | Estimate | Label |
|---|---|---|
| beef_burgers | 250 kcal, 17p | 257 kcal, 26.0p |
| greek_yoghurt | 130 kcal, 5.5p | 166 kcal, 9.8p |
| protein_granola | 390 kcal, 30p | 416 kcal, 21.0p |
| burger_buns | 330 kcal, 9p | 296 kcal, 7.8p |
| noodles | 150 kcal, 4.5p | 137 kcal, 5.6p |
| gnocchi | 155 kcal, 4p | 133 kcal, 4.7p |
| sweet_potato | 86 kcal, 1.6p | 42 kcal, 2.0p |
| edamame | 121 kcal, 11p | 142 kcal, 13.0p |
| peas_frozen | 66 kcal, 5.5p | 85 kcal, 5.7p |
| garlic_frozen | 119 kcal, 6.4p | 98 kcal, 7.9p |
| kidney_beans | 110 kcal, 8p | 99 kcal, 8.3p |
| coconut_milk | 180 kcal, 1.5p | 112 kcal, 0.0p |
| soy_sauce | 60 kcal, 6p | 106 kcal, 2.7p |
| teriyaki | 150 kcal, 2p | 262 kcal, 1.5p |
| sriracha | 100 kcal, 2p | 141 kcal, 2.0p |
| sweet_chilli | 230 kcal, 0.5p | 152 kcal, 0.0p |
| lemon_juice | 22 kcal, 0.4p | 33 kcal, 1.0p |
| garam_masala | 300 kcal, 12p | 338 kcal, 11.6p |
| red_curry_paste | 120 kcal, 2p | 284 kcal, 4.2p |
| harissa | 200 kcal, 3p | 459 kcal, 2.9p |
| chipotle_paste | 100 kcal, 2p | 43 kcal, 1.8p |
| tikka_paste | 200 kcal, 3p | 270 kcal, 3.0p |
| pesto | 450 kcal, 5p | 381 kcal, 3.8p |
| peri_peri | 90 kcal, 1p | 49 kcal, 0.6p |
| tahini | 600 kcal, 17p | 648 kcal, 20.0p |
| mirin | 230 kcal, 0p | 331 kcal, 0.0p |
| mozzarella | 280 kcal, 20p | 285 kcal, 23.1p |
| cheddar_light | 270 kcal, 32p | 274 kcal, 30.2p |
| guacamole | 150 kcal, 1.5p | 109 kcal, 1.9p |
| pepperoni | 450 kcal, 22p | 414 kcal, 18.0p |

The app's own table had the same problem in one place that matters: chicken breast was 165 kcal and 31g protein per 100g (a cooked value) against 112 kcal and 23g on the raw pack. Fixed in `foodDatabase.js`; planned protein drops about 7g a day and days on target fall from 76% to 67% until the planner is retuned.

## Flags for you

- **sweet_potato**: the M&S frozen label says 42 kcal and 7.1g carbs per 100g, which is not sweet potato. The app keeps the old 86 kcal until you check the pack.
- **Basis**: spinach, edamame and frozen peppers only print a cooked column. Frozen mixed veg prints 'as sold' with no per-100 stated. Rigatoni's label is dry weight; the app counts cooked weight, so pasta macros were not swapped.
- **bananas**: label gives kJ only, kcal derived (91).

## Offers ending 29 Dec (23 of 78 picks)

The brief's sample week (£40.88 till, £57.75 true) used offer prices. At shelf prices the same week is **£43.48 till, £61.87 true**, and the one-off cupboard stock-up goes from £63 to £73. The app now falls back to the shelf price by itself after an `offerEnds` date.

| Item | Now | Shelf |
|---|---|---|
| coconut_water | £2.50 | £4.30 |
| sourdough | £1.90 | £2.20 |
| wedges | £1.47 | £2.95 |
| coconut_milk | £1.50 | £2.00 |
| sesame_oil | £2.60 | £3.50 |
| olive_oil_spray | £2.50 | £5.00 |
| honey | £2.00 | £2.60 |
| peanut_butter | £5.95 | £7.50 |
| sweet_chilli | £1.90 | £2.55 |
| light_mayo | £3.00 | £3.90 |
| stock_cubes | £1.50 | £2.10 |
| hoisin | £3.00 | £4.00 |
| cumin | £1.10 | £1.30 |
| chilli_flakes | £1.15 | £1.40 |
| chilli_powder | £1.10 | £1.30 |
| ground_coriander | £1.10 | £1.30 |
| harissa | £3.95 | £4.95 |
| chipotle_paste | £1.80 | £2.20 |
| fajita_seasoning | £0.90 | £1.35 |
| pesto | £2.00 | £2.80 |
| peri_peri | £3.50 | £4.50 |
| tahini | £2.25 | £2.95 |
| cheddar_light | £2.15 | £2.65 |

Smart Pass (10% member) prices were in the catalogue for garam masala and smoked paprika; they are replaced by the list price (£3.00, £2.50).

## Shelf life: catalogue vs what Ocado guarantees

`shelf_days` stays as the working figure; Ocado's number is stored beside it as `ocado_guaranteed`. Where the catalogue is longer, the planner should treat the gap as a freeze-it case, not a promise.

| Item | Catalogue | Ocado guarantees |
|---|---|---|
| chicken_breast | 4d | 2d+ |
| beef_burgers | 5d | 3d+ |
| eggs | 28d | 7d+ |
| greek_yoghurt | 14d | 7d+ |
| milk | 10d | 7d+ |
| coconut_water | 180d | 14d+ |
| bananas | 6d | 3d+ |
| sourdough | 5d | 3d+ |
| burger_buns | 5d | 4d+ |
| gnocchi | 21d | 14d+ |
| cheddar_light | 30d | 14d+ |
| guacamole | 7d | 3d+ |
| pepperoni | 30d | 7d+ |

## Not done yet

- Tiers (cupboard, freezer, weekly, per_plan) are in the data but the planner does not use them until the engine work (sections 4 and 5).
- Product switches that change planner behaviour (M&S rice pouch, M&S brioche buns, frozen 750g mince, Pip & Nut 1kg) are held for that work: they change pack sizes and lives the planner relies on.
- Alternatives are in the catalogue; the shop list does not offer them yet.
