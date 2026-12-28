"""Build zofood's ingredient catalogue from the Ocado scan.

Tiers (how the item gets bought):
  cupboard  - always kept; long shelf life; restock only when it runs out
  freezer   - frozen staple; restock when low
  weekly    - perishable core bought most weeks
  per_plan  - bought ONLY in a week where a planned meal uses it

Macros are per 100g/100ml from typical UK pack labels. They are estimates:
Claude Code should verify each against the Ocado product page before trusting them.
Shelf lives are estimates too.
"""
import json, sys

scan = json.load(open("zofood_ocado_scan.json"))["results"]

def find(query, needle):
    rows = scan.get(query)
    if not isinstance(rows, list):
        sys.exit(f"query missing: {query}")
    for r in rows:
        if needle.lower() in (r["name"] + " " + r["size"]).lower():
            return r
    sys.exit(f"no '{needle}' in '{query}': {[r['name'] for r in rows]}")

def prod(r, why=None):
    o = {"ocado_id": r["id"], "name": r["name"], "pack": r["size"], "price": r["price"]}
    if r.get("was"): o["was"] = r["was"]
    if r.get("unit"): o["unit_price"] = f"£{r['unit']}/{r['per']}"
    if why: o["why"] = why
    return o

# key: (query, needle, tier, kcal,p,c,f per 100, shelf_unopened_days, shelf_opened_days, uses, notes, [alternatives (query, needle, why)])
C = {}
def add(key, q, n, tier, mac, shelf, uses, notes="", alts=()):
    C[key] = dict(key=key, tier=tier, pick=prod(find(q, n)),
                  macros_per_100=dict(zip(["kcal","protein","carbs","fat"], mac)),
                  shelf_days={"unopened": shelf[0], "opened": shelf[1]},
                  uses=uses, notes=notes,
                  alternatives=[prod(find(aq, an), why) for aq, an, why in alts])

def manual(key, tier, name, pack, price, mac, shelf, uses, notes="", **extra):
    """An item whose product and price come from the user, not the scan. Macros are label-typical
    estimates until the Ocado page is read, so macros_source stays estimate_unverified."""
    C[key] = dict(key=key, tier=tier, pick=dict(ocado_id=None, name=name, pack=pack, price=price, source="user", **extra.pop("pick", {})),
                  macros_per_100=dict(zip(["kcal","protein","carbs","fat"], mac)),
                  shelf_days={"unopened": shelf[0], "opened": shelf[1]}, uses=uses, notes=notes, alternatives=[], **extra)

# ---------- PROTEIN (weekly) ----------
add("chicken_breast", "chicken breast fillets", "Breast Fillets 650g", "weekly", (106,24,0,1.1), (4,2),
    ["all"], "Buy 2. Freeze the second pack on delivery day if it's for meals after day 3.",
    [("chicken breast fillets", "2 Skinless", "Smaller 350g top-up"),
     ("chicken breast fillets", "Chunks", "Pre-diced, saves prep, but £10/kg vs £7.62")])
add("beef_mince_5", "lean beef mince 5% fat", "Fresher For Longer Lean Beef", "weekly", (137,22,0,5), (7,1),
    ["italian","mexican","chinese"], "Ocado Fresher For Longer 5% 500g, always. One meal is half the pack (250g).", [])
add("beef_burgers", "ocado beef burgers quarter pounder", "Reduced Fat", "weekly", (205,20,3,12.5), (5,1),
    ["american"], "Ocado Reduced Fat Quarter Pounders 454g, 4 patties. Bought almost every week.",
    [("ocado beef burgers quarter pounder", "Ocado 4 Quarter Pounder", "Full fat, 60p cheaper")])
add("eggs", "ocado medium free range eggs", "Medium Free Range Eggs", "weekly", (131,12.6,0.1,9), (28,28),
    ["all"], "12-pack. Pick the 12, not the 6 (25p vs 31p each).",
    [("ocado medium free range eggs", "Large Free Range Eggs", "Large if medium is out")])

# ---------- DAIRY / BREAKFAST (weekly) ----------
add("greek_yoghurt", "greek yoghurt 1kg", "Estate Dairy 10% Greek Style Nat", "weekly", (130,5.5,4,10), (14,7),
    ["breakfast","smoothie","indian","middle_eastern"], "His favourite. 1kg tub now that smoothies are in.",
    [("greek yoghurt 1kg", "M&S Collection 10%", "Same style, 25p cheaper"),
     ("greek yoghurt 1kg", "Odysea", "2% fat, more protein per kcal")])
add("milk", "semi skimmed milk 4 pints", "Semi Skimmed Milk 4 Pi", "weekly", (46,3.6,4.7,1.7), (10,5),
    ["breakfast","smoothie"], "4 pint is 77p/L vs £1.14/L for 2 pint.",
    [("semi skimmed milk 4 pints", "Semi Skimmed Milk 2 Pi", "Only if a week needs under 1L")])
add("coconut_water", "coconut water 1 litre", "Innocent Coconut Water", "weekly", (19,0,4.5,0), (180,3),
    ["drink"], "A category, not one product: pick whichever 1L is cheapest or on offer that week (usually about £2.50).",
    [("coconut water 1 litre", "Vita Coco", "When the Innocent offer ends — same price as Innocent full price")])
add("protein_granola", "surreal granola", "Choco", "weekly", (390,30,30,15), (90,30),
    ["breakfast"], "1 pack = 1 week.",
    [("protein granola", "Lizi's High Protein Nuts", "£3 on offer, 350g, less protein per 100g")])
add("bananas", "bananas", "Fyffes", "weekly", (89,1.1,23,0.3), (6,0),
    ["smoothie","breakfast"], "Smoothies: peel, slice, freeze on delivery day. Ocado's frozen banana is £9.67/kg, this is ~£1.30/kg.",
    [("bananas", "Ocado Rainforest", "If Fyffes is out")])

# ---------- CARBS ----------
add("rice_pouch", "microwave basmati rice pouch", "M&S Microwave Basmati", "weekly", (152,3.2,32,1.5), (180,1),
    ["indian","thai","korean","chinese","japanese","mexican"], "70p vs £1 for Tilda. Same thing.",
    [("microwave basmati rice pouch", "Tilda Microwave Pure Basmati", "If M&S is out"),
     ("microwave rice 250g", "Jasmine", "Thai weeks")])
add("rigatoni", "rigatoni pasta 500g", "Napolina", "cupboard", (355,12,71,1.5), (730,365),
    ["italian"], "Always kept. 500g lasts 2-3 weeks.",
    [("penne pasta 1kg", "Ocado Penne Pasta 500g", "69p, half the price")])
add("sourdough", "jason's sourdough", "Great White", "weekly", (240,8.5,47,1.2), (5,5),
    ["breakfast","sandwich"], "Lasts ~5 days. Plan toast/sandwich meals inside that window, or freeze half.", [])
add("burger_buns", "brioche burger buns", "Ocado Large Seeded", "weekly", (290,11,47,6), (7,7),
    ["american"], "Ocado Large Seeded Burger Buns, 4-pack, £1.00. Not brioche.", [])
add("naan", "naan bread", "Plain Naan", "per_plan", (290,8.5,50,6), (7,3),
    ["indian"], "Only in curry weeks. Freezes fine.",
    [("naan bread", "Garlic & Coriander", "Same price")])
add("wraps", "plain tortilla wraps", "Old El Paso", "per_plan", (300,8,52,6.5), (14,5),
    ["mexican","middle_eastern"], "Only when a wrap meal is planned.",
    [("plain tortilla wraps", "Mission Protein", "More protein, 6 not 8")])
add("noodles", "straight to wok noodles", "Amoy Straight To Wok Medium", "per_plan", (140,4.5,29,0.9), (180,1),
    ["chinese","korean","thai","japanese"], "Amoy Straight to Wok, 2 x 150g, £2.15 (medium; udon or rice are the same price). One pouch is one portion, so a pack is two meals. A planner carb like the rice pouch.",
    [("straight to wok noodles", "Amoy Straight To Wok Udon", "Thicker, same price")])
add("gnocchi", "gnocchi", "Dell'Ugo Fresh Potato", "per_plan", (155,4,33,0.3), (21,2),
    ["italian"], "3 minutes in a pan. Good fast carb swap for pasta.", [])
add("sweet_potato", "diced sweet potato", "M&S Sweet Potato Frozen", "freezer", (86,1.6,20,0.1), (180,1),
    ["all"], "Frozen 600g at £3.33/kg beats fresh diced (£4.86/kg) and doesn't go off. Regular from now on.",
    [("diced sweet potato", "Ocado Diced Sweet Potato", "Fresh, if frozen is out")])
add("wedges", "frozen potato wedges", "McCain", "freezer", (150,2.5,24,4.5), (180,1),
    ["american"], "Burger side. Half price at the moment.", [])
add("oats", "porridge oats", "Quaker", "cupboard", (375,11,60,8), (365,90),
    ["smoothie","breakfast"], "Cheapest dense calories in the catalogue. A scoop in a smoothie closes the calorie gap.", [])

# ---------- FROZEN VEG / FRUIT (freezer) ----------
add("spinach_frozen", "frozen spinach", "Ocado Frozen Leaf Spinach", "freezer", (23,2.9,0.4,0.4), (365,1),
    ["indian","italian","all"], "900g for £1.70.", [("frozen spinach", "M&S Whole Leaf", "750g £1.50")])
add("broccoli_frozen", "frozen broccoli florets", "Frozen Broccoli Florets 1kg", "freezer", (34,2.8,4,0.4), (365,1),
    ["all"], "1kg for £1.30.", [])
add("peas_frozen", "frozen peas", "Ocado Frozen Garden Peas", "freezer", (66,5.5,8,1), (365,1),
    ["all"], "", [])
add("peppers_frozen", "frozen sliced peppers", "Ocado Frozen Sliced Mixed Peppers", "freezer", (25,1,4,0.3), (365,1),
    ["mexican","chinese","korean","thai"], "Fajitas and stir fries without buying fresh peppers.", [])
add("onions_frozen", "frozen chopped onions", "Ocado Frozen Diced White Onions", "freezer", (36,1.2,7.5,0.2), (365,1),
    ["all"], "The single biggest unlock — almost every cuisine starts with onion, and this means no fresh onions rotting.", [])
add("garlic_frozen", "frozen chopped garlic", "Ocado Frozen Chopped Garlic", "freezer", (119,6.4,24,0.5), (365,1),
    ["all"], "Optional upgrade over garlic granules.", [])
add("mixed_veg_frozen", "frozen mixed vegetables", "Birds Eye Country", "freezer", (50,3,7,0.5), (365,1),
    ["all"], "", [])
add("berries_frozen", "frozen mixed berries", "Summer Fruits", "freezer", (40,1,7,0.2), (365,1),
    ["smoothie"], "Alternate week to week with mango and banana.",
    [("frozen strawberries", "Ocado Frozen Strawberries", "350g £3.10"),
     ("frozen mixed berries", "Blueberries", "350g £3.10")])
add("mango_frozen", "frozen mango chunks", "Ocado Frozen Mango", "freezer", (60,0.8,14,0.4), (365,1),
    ["smoothie"], "Smoothie rotation.", [])

# ---------- TINS (cupboard) ----------
# Tins are out except coconut milk and the passata carton (his final ingredient list, Dec 2026).
add("passata", "passata", "Ocado Italian Passata", "cupboard", (30,1.3,5,0.2), (730,5),
    ["italian"], "80p.", [])
add("coconut_milk", "coconut milk tin", "Tropical Sun 100% Natural", "per_plan", (180,1.5,2.5,18), (730,3),
    ["thai","indian"], "Only in Thai/curry weeks. Mini 165ml tin exists for one portion.",
    [("coconut milk tin", "Mini 165ml", "60p single-portion tin — no waste"),
     ("light coconut milk", "Blue Dragon Light", "Lighter, but £2.90")])

# ---------- ALWAYS-KEPT SAUCES & OILS (cupboard) ----------
add("soy_sauce", "soy sauce", "M&S Dark Soy", "cupboard", (60,6,8,0), (730,365), ["chinese","japanese","korean","thai"], "", [("soy sauce","Kikkoman","Better flavour, nearly 3x the price")])
add("sesame_oil", "toasted sesame oil", "Lee Kum Kee Pure Sesame", "cupboard", (900,0,0,100), (730,365), ["chinese","japanese","korean"], "", [])
add("olive_oil_spray", "olive oil spray", "Filippo Berio Extra Virgin", "cupboard", (820,0,0,91), (730,365), ["all"], "Half price at £2.50. Lasts ~3 weeks.", [])
add("peanut_butter", "peanut butter crunchy", "Pip & Nut Crunchy Peanut Butter 1kg", "cupboard", (610,28,10,49), (365,90), ["breakfast","smoothie","thai"], "1kg on offer at £5.95 — half the per-kg price of the 300g.", [("peanut butter crunchy","Pip & Nut Crunchy Peanut Butter 300g","Smaller jar")])
add("sriracha", "sriracha", "Thai Dragon Sriracha", "cupboard", (100,2,20,1), (730,365), ["all"], "", [])
add("light_mayo", "light mayonnaise", "Hellmann's Light Squeezy", "cupboard", (260,0.7,7,25), (365,90), ["american","sandwich"], "", [])
add("oyster_sauce", "oyster sauce", "Lee Kum Kee Panda", "cupboard", (110,2,25,0), (730,180), ["chinese"], "", [])
add("fish_sauce", "fish sauce", "Healthy Boy", "cupboard", (35,5,4,0), (730,365), ["thai"], "Keeps for a year once open.", [])
add("lime_juice", "lime juice", "M&S Lime Juice", "cupboard", (25,0.4,1.5,0.1), (365,60), ["thai","mexican"], "Replaces fresh limes.", [])
add("lemon_juice", "lemon juice", "M&S Lemon Juice", "cupboard", (22,0.4,1.6,0.1), (365,60), ["middle_eastern","italian"], "", [])

# ---------- SPICES (cupboard) - East End is ~5x cheaper per gram ----------
for key, q, n, uses in [
    ("cumin", "ground cumin", "East End", ["indian","mexican","middle_eastern"]),
        ("chilli_flakes", "chilli flakes", "East End", ["all"]),
    ("chilli_powder", "east end chilli powder", "East End Chilli Powder 100g", ["indian","mexican"]),
    ("turmeric", "east end turmeric", "East End Turmeric", ["indian"]),
    ("ground_coriander", "east end ground coriander", "100g", ["indian","mexican"]),
    ("garam_masala", "garam masala", "Bart", ["indian"]),
    ("garlic_granules", "garlic granules", "Cook with M&S", ["all"]),
    ("onion_granules", "onion granules", "M&S Onion", ["all"]),
    ("oregano", "dried oregano", "M&S Dried Oregano", ["italian","mexican"]),
    ("black_pepper", "ground black pepper", "Schwartz Ground Black Pepper", ["all"]),
]:
    add(key, q, n, "cupboard", (300,12,45,12), (730,365), uses,
        "East End ranges are ~5x cheaper per gram than Schwartz/Bart for the same thing." if "East End" in n else "")

# ---------- PER-PLAN FLAVOUR (bought only when a meal needs it) ----------
add("red_curry_paste", "blue dragon red curry paste pot", "Pot", "per_plan", (120,2,10,8), (365,1), ["thai"], "50g single-use pot — exactly one curry, nothing left to go off.", [("thai red curry paste","M&S Thai Red","190g jar if cooking Thai twice that week")])
add("green_curry_paste", "thai green curry paste", "M&S Thai Green Curry Paste", "per_plan", (130,2,10,9), (365,28), ["thai"], "", [])
add("harissa", "harissa paste", "Belazu Rose Harissa", "per_plan", (200,3,15,14), (365,42), ["middle_eastern"], "Wrap weeks. £3.95 on offer.", [])
add("gochujang", "gochujang", "Yutaka", "per_plan", (220,4,45,2), (365,180), ["korean"], "Keeps months once open, so it can graduate to cupboard if Korean comes up often.", [])
add("chipotle_paste", "chipotle paste", "Santa Maria", "per_plan", (100,2,10,6), (365,42), ["mexican"], "", [])
add("tikka_paste", "tikka masala paste", "Patak's Tikka Masala Curry Paste Pot", "per_plan", (200,3,12,15), (365,1), ["indian"], "2 x 70g pots — one curry each.", [])
add("fajita_seasoning", "fajita seasoning", "Santa Maria Medium Fajita", "per_plan", (300,8,50,5), (365,365), ["mexican"], "90p.", [])
add("pesto", "green pesto", "Filippo Berio Classic Pesto 190g", "per_plan", (450,5,5,45), (365,5), ["italian"], "Goes off in ~5 days once open — plan 2 pesto meals close together.", [])
add("peri_peri", "peri peri sauce", "Nando's Peri-Peri Sauce Medium", "per_plan", (90,1,10,5), (365,90), ["american","portuguese"], "500g on offer is better value than the 125g.", [])
add("tahini", "tahini", "Epicure", "per_plan", (600,17,20,53), (365,180), ["middle_eastern"], "", [])
add("mozzarella", "grated mozzarella", "M&S Grated Mozzarella", "per_plan", (280,20,2,21), (14,5), ["italian","mexican"], "Grated, for wraps and pasta bakes.", [("grated mozzarella","Ocado Mozzarella","150g ball, £1.60 — tear it instead")])
add("smoked_paprika", "smoked paprika", "Bart Sweet Smoked", "cupboard", (300,14,35,13), (730,365), ["mexican","all"], "Has to be smoked — East End only sells plain paprika.", [("smoked paprika","East End Paprika","Plain, not smoked — £1.10")])
add("cheddar_light", "light cheddar grated", "Cathedral City High Protein Half Fat", "per_plan", (270,32,1,15), (30,5), ["mexican","sandwich"], "High-protein half-fat.", [])
add("guacamole", "guacamole", "Ocado Guacamole", "per_plan", (150,1.5,5,14), (7,2), ["mexican"], "£1.40 vs £2.50 Holy Moly.", [("guacamole","Holy Moly Guacamole Jalapeno","His usual — £1.10 more")])
add("pepperoni", "sliced pepperoni", "Ocado Sliced Spicy Pepperoni", "per_plan", (450,22,1,40), (30,5), ["snack"], "Snack, not a meal ingredient. 130g for £2.35 vs Properoni 80g £2.70.", [("sliced pepperoni","Properoni Classic","His usual")])

# ---------- ADDED (his final ingredient list, Dec 2026) ----------
manual("salmon", "weekly", "Ocado 2 Salmon Skin On Mid/Tail Fillets", "240g", 4.55, (208,20,0,13), (2,1),
    ["japanese","chinese"], "One meal is the whole pack (2 fillets). Freezable on delivery day.", freezable=True)
manual("prawns", "freezer", "Tiger Delight Large Raw Peeled King Prawns", "400g", 6.00, (70,16,0,0.7), (180,1),
    ["chinese","thai"], "Two meals of 200g. Rule: of the raw peeled king prawns on offer, prefer the biggest with the lowest price per kg that week.", freezable=True)
manual("edamame", "weekly", "M&S Edamame Beans", "160g", 2.20, (125,12,6,5.5), (5,1),
    ["japanese","chinese"], "Chilled, not frozen, so it only lasts a few days: planned early in the week.")
manual("xo_sauce", "home", "XO sauce (from home)", "", 0.0, (420,14,20,31), (365,365),
    ["chinese"], "He brings it from home. A cupboard item that never goes on the shop list.")

# macros I am not asserting from a label: these keep the estimate and are flagged unverified
CHANGED = {"beef_mince_5", "beef_burgers", "burger_buns", "noodles"}

# ---- merge in what the Ocado product pages say (run parse_nutrition.py first) -------------
# Macros, list price, offer, Ocado's guaranteed life and freezing come from the page itself.
# Anything a page doesn't print (spices carry no nutrition table) keeps its estimate and is
# marked macros_source = "estimate_unverified" so the app and the gate can see it.
import os
CHECKED = "2026-12-27"
if os.path.exists("nutrition_scraped.json"):
    SC = json.load(open("nutrition_scraped.json"))
    for k, it in C.items():
        s = SC.get(k)
        if k in CHANGED: it['macros_source'] = 'estimate_unverified'; continue
        if k in ('salmon','prawns','edamame','xo_sauce'): continue
        if not s: continue
        n = s.get("nutrition") or {}
        est = it["macros_per_100"]
        if n.get("kcal") is not None and None not in (n.get("protein"), n.get("carbs"), n.get("fat")):
            new = {"kcal": round(n["kcal"]), "protein": n["protein"], "carbs": n["carbs"], "fat": n["fat"]}
            for extra in ("fibre", "sat", "salt"):
                if n.get(extra) is not None: new[extra] = n[extra]
            if new != {x: est.get(x) for x in new}: it["macros_estimate"] = est
            it["macros_per_100"] = new
            it["macros_source"] = "ocado_label"
            basis = n.get("basis", "")
            if "cook" in basis.lower() and "uncooked" not in basis.lower(): it["macros_basis"] = "cooked (label gives no as-sold column)"
            if "100" not in basis: it["macros_basis"] = "as sold, per-100 not stated on label"
        elif k == "bananas" and n.get("kj"):
            it["macros_estimate"] = est
            it["macros_per_100"] = {"kcal": round(n["kj"] / 4.184), "protein": n["protein"], "carbs": n["carbs"], "fat": n["fat"], "fibre": n.get("fibre")}
            it["macros_source"] = "ocado_label"; it["macros_basis"] = "kcal derived from kJ"
        else:
            it["macros_source"] = "estimate_unverified"
        pk = it["pick"]
        pk["price_checked_at"] = CHECKED
        if s.get("price") is not None:
            if abs(s["price"] - pk["price"]) > 0.005: pk["price_in_catalogue"] = pk["price"]
            pk["price"] = s["price"]
            pk["regular_price"] = s.get("was_price", s["price"])
            if s.get("was_price"):
                pk["offer_ends"] = s.get("offer_ends")
        if s.get("smart_pass_price"): pk["smart_pass_price"] = s["smart_pass_price"]
        if s.get("life_days") is not None: it["shelf_days"]["ocado_guaranteed"] = s["life_days"]
        if s.get("opened_days") is not None: it["shelf_days"]["ocado_opened"] = s["opened_days"]
        it["freezable"] = bool(s.get("freezable"))
        it["ocado_url"] = s["url"]

out = {"generated_from": "Ocado scan, " + json.load(open("zofood_ocado_scan.json"))["scanned_at"][:10],
       "notes": "Macros, prices and Ocado shelf life are read from each product page (macros_source: ocado_label). Items marked estimate_unverified have no nutrition table on Ocado. shelf_days.unopened/opened are the working figures; ocado_guaranteed/ocado_opened are what Ocado prints. price_checked_at is the scan date, and offer prices lapse on offer_ends.",
       "tiers": {"cupboard": "always kept, restock when empty",
                 "freezer": "frozen staple, restock when low",
                 "weekly": "perishable core, bought most weeks",
                 "per_plan": "bought only in weeks a planned meal uses it",
                 "home": "from home, never on the shop list"},
       "items": C}
json.dump(out, open("ingredient_catalogue.json", "w"), indent=1, ensure_ascii=False)
from collections import Counter
print(len(C), "items", dict(Counter(v["tier"] for v in C.values())))
