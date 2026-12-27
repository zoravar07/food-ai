"""Price and macro-check a realistic 17-meal week from the catalogue.

Till cost = what you pay at checkout that week (whole packs of weekly + per_plan items).
Weekly cost = till for weekly/per_plan + only the used fraction of cupboard/freezer packs.
"""
import json, math, re

cat = json.load(open("ingredient_catalogue.json"))["items"]

# grams per pack, where the pack label isn't a plain weight/volume
PACK_G = {"eggs": 12 * 50, "bananas": 5 * 100, "burger_buns": 4 * 70, "naan": 2 * 130,
          "wraps": 8 * 62, "tikka_paste": 140, "stock_cubes": 80}

def pack_grams(k):
    if k in PACK_G: return PACK_G[k]
    p = cat[k]["pick"]["pack"].lower().replace(" ", "")
    m = re.match(r"([\d.]+)x([\d.]+)(g|ml)", p)
    if m: return float(m[1]) * float(m[2])
    m = re.match(r"([\d.]+)(kg|g|l|ml)", p)
    n, u = float(m[1]), m[2]
    return n * 1000 if u in ("kg", "l") else n

MEALS = {
  # breakfasts (5 of 7 days — he skips some). Smoothies get a granola topping so the pack is used up.
  "smoothie":      {"milk": 300, "greek_yoghurt": 150, "berries_frozen": 100, "bananas": 100, "oats": 50, "peanut_butter": 20, "honey": 10, "protein_granola": 45},
  "smoothie_mango":{"milk": 300, "greek_yoghurt": 150, "mango_frozen": 100, "bananas": 100, "oats": 50, "peanut_butter": 20, "protein_granola": 45},
  "granola_bowl":  {"greek_yoghurt": 225, "protein_granola": 80, "milk": 150, "bananas": 100},
  # lunches
  "teriyaki_bowl": {"chicken_breast": 250, "rice_pouch": 250, "edamame": 120, "teriyaki": 30, "sesame_oil": 5},
  "sweet_chilli_bowl": {"chicken_breast": 250, "rice_pouch": 250, "broccoli_frozen": 150, "sweet_chilli": 25},
  "eggs_on_sourdough": {"eggs": 200, "sourdough": 120, "spinach_frozen": 80, "olive_oil_spray": 2},
  "chicken_sandwich": {"chicken_breast": 200, "sourdough": 120, "light_mayo": 20},
  "mince_chilli":  {"beef_mince_5": 175, "rice_pouch": 250, "kidney_beans": 200, "chopped_tomatoes": 200, "onions_frozen": 60, "cumin": 2, "smoked_paprika": 2, "chilli_powder": 1},
  # dinners
  "thai_red_curry": {"chicken_breast": 300, "red_curry_paste": 25, "coconut_milk": 200, "peppers_frozen": 120, "rice_pouch": 250, "fish_sauce": 5, "lime_juice": 5},
  "burger_night":  {"beef_burgers": 227, "burger_buns": 140, "wedges": 250, "light_mayo": 15},
  "mince_rigatoni":{"beef_mince_5": 200, "rigatoni": 150, "passata": 200, "onions_frozen": 60, "oregano": 1, "garlic_granules": 2},
  # snacks that finish packs off
  "pb_toast":      {"sourdough": 90, "peanut_butter": 30},
  "boiled_eggs":   {"eggs": 200},
}
WEEK = (["smoothie", "smoothie", "smoothie_mango", "granola_bowl", "granola_bowl"] +
        ["teriyaki_bowl", "sweet_chilli_bowl", "eggs_on_sourdough", "chicken_sandwich", "mince_chilli", "mince_chilli"] +
        ["thai_red_curry", "thai_red_curry", "burger_night", "burger_night", "mince_rigatoni", "mince_rigatoni"])
SNACKS = ["pb_toast", "eggs_on_sourdough", "boiled_eggs"]
assert len(WEEK) == 17

use = {}
for m in WEEK + SNACKS:
    for k, g in MEALS[m].items(): use[k] = use.get(k, 0) + g
use["coconut_water"] = 1000  # drink

till = weekly = 0.0
kcal = prot = 0.0
lines = []
for k, g in sorted(use.items(), key=lambda x: cat[x[0]]["tier"]):
    it = cat[k]; pg = pack_grams(k); price = it["pick"]["price"]; tier = it["tier"]
    packs = math.ceil(g / pg - 1e-9)
    mac = it["macros_per_100"]
    kcal += mac["kcal"] * g / 100; prot += mac["protein"] * g / 100
    if tier in ("weekly", "per_plan"):
        cost = packs * price; till += cost; weekly += cost
        lines.append(f"  {tier:8} {k:18} {g:>6.0f}g  {packs} x £{price:.2f} = £{cost:.2f}")
    else:
        frac = g / pg; cost = frac * price; weekly += cost
        till += 0  # restocked only when it runs out
        lines.append(f"  {tier:8} {k:18} {g:>6.0f}g  {frac:4.0%} of a £{price:.2f} pack = £{cost:.2f}")

print("\n".join(l for l in lines if "weekly" in l or "per_plan" in l))
print(f"\nPerishable + per-plan at the till:   £{till:.2f}")
print(f"True weekly cost incl. used share of cupboard/freezer: £{weekly:.2f}")
print(f"\nFrom the 17 planned meals: {kcal/7:,.0f} kcal/day, {prot/7:.0f} g protein/day")
for out_kcal in (0, 900, 1800):
    print(f"  + {out_kcal//900} meal(s) out (~900 kcal each): {(kcal+out_kcal)/7:,.0f} kcal/day")

cupboard_build = sum(v["pick"]["price"] for v in cat.values() if v["tier"] == "cupboard")
freezer_build = sum(v["pick"]["price"] for v in cat.values() if v["tier"] == "freezer")
print(f"\nOne-time cupboard stock-up (every cupboard item once): £{cupboard_build:.2f}")
print(f"One-time freezer stock-up (every freezer item once):  £{freezer_build:.2f}")
