"""Parse per-100 nutrition, price and shelf life out of scraped Ocado product pages.

Input: a Firecrawl batch export (json with `rows`, each row has `tag` = catalogue key and
`content` = page markdown). Output: docs/v2/nutrition_scraped.json.
Usage: python3 parse_nutrition.py export.json
"""
import json, re, sys

def num(s):
    s = re.sub(r"(\d),(\d)", r"\1.\2", s.replace("\\", "")).strip()   # "6,5 g" -> 6.5
    if s.startswith("<"):
        return 0.0
    m = re.search(r"[\d.]+", s)
    return float(m.group()) if m else None

def pick_col(header):
    """Choose the per-100 column. Prefer as sold / frozen / raw over cooked or baked."""
    cands = [i for i, h in enumerate(header) if "100" in h.lower()]
    if not cands:   # some tables only say "As Sold" (assumed per 100g, flagged in the catalogue)
        cands = [i for i, h in enumerate(header) if "as sold" in h.lower()]
    if not cands: return None
    def rank(i):
        h = header[i].lower()
        if "sold" in h or "frozen" in h or "raw" in h or "uncooked" in h: return 0
        if "cook" in h or "bake" in h or "fried" in h or "prepared" in h: return 2
        return 1
    return min(cands, key=rank)

def nutrition(md):
    m = re.search(r"## Nutritional data(.*?)(?=\n## )", md, re.S)
    if not m:
        return None
    block = m.group(1)
    lines = [l for l in block.splitlines() if l.startswith("|")]
    if len(lines) < 3:
        return {"raw": block.strip()[:300]}
    header = [c.strip() for c in lines[0].strip("|").split("|")]
    col = pick_col(header)
    if col is None:
        return {"raw": block.strip()[:300]}
    out = {"basis": header[col].replace("<br>", " ").replace("\\", "").strip(), "columns": header}
    prev = ""
    for l in lines[2:]:
        cells = [c.strip().replace("\\", "") for c in l.strip("|").split("|")]
        if len(cells) <= col: continue
        label = cells[0].lower().strip(" -")
        if not label: label = prev            # blank label: row continues the one above
        if label in ("kcal", "kj"): label = "energy"   # "- kcal" continuation rows
        prev = label
        v = cells[col]
        rowtxt = " ".join(cells[:2]).lower()   # label + unit cell
        if label.startswith("energy"):
            vl = v.lower().replace(" ", "")
            mk = re.search(r"([\d.]+)kcal", vl)
            mj = re.search(r"([\d.]+)kj", vl)
            if mk: out["kcal"] = float(mk.group(1))          # "691kJ/165kcal" or "165kcal"
            elif "kcal" in rowtxt: out["kcal"] = num(v)      # unit lives in the label: "Energy kcal | 127"
            if mj: out.setdefault("kj", float(mj.group(1)))
            elif "kj" in rowtxt and "kcal" not in rowtxt: out.setdefault("kj", num(v))
        elif label.startswith("fat"): out["fat"] = num(v)
        elif label.startswith("of which sat") and "sat" not in out: out["sat"] = num(v)
        elif label.startswith("carbohydrate"): out["carbs"] = num(v)
        elif label.startswith("of which sugar") and "sugars" not in out: out["sugars"] = num(v)
        elif label.startswith("fibre"): out["fibre"] = num(v)
        elif label.startswith("protein"): out["protein"] = num(v)
        elif label.startswith("salt"): out["salt"] = num(v)
    return out

def page(md):
    d = {}
    m = re.search(r"Life (\d+)(d|w)\+", md)
    if m: d["life_days"] = int(m.group(1)) * (7 if m.group(2) == "w" else 1)
    # first standalone price line after the title: "£now" or "£now£was" (offer)
    t = md.find("\n# ")
    m = re.search(r"^£([\d.]+)(?:£([\d.]+))?\s*$", md[t:], re.M)
    if m:
        d["price"] = float(m.group(1))
        if m.group(2): d["was_price"] = float(m.group(2))
    m = re.search(r"when you order by (\d\d)/(\d\d)/(\d{4})", md)
    if m: d["offer_ends"] = f"{m.group(3)}-{m.group(2)}-{m.group(1)}"
    m = re.search(r"Save 10% with Smart Pass\*\*[^£]*£([\d.]+)", md)
    if m: d["smart_pass_price"] = float(m.group(1))
    st = re.search(r"## Storage\n\n(.*?)(?=\n## )", md, re.S)
    if st: d["storage"] = " ".join(st.group(1).split())[:400]
    if st:
        m = re.search(r"(?:once opened|after opening|when opened|opened)[^.]{0,80}?(\d+)\s*(day|week|month)", d["storage"], re.I)
        if m: d["opened_days"] = int(m.group(1)) * {"day": 1, "week": 7, "month": 30}[m.group(2).lower()]
    d["freezable"] = "Suitable for freezing" in md
    return d

rows = json.load(open(sys.argv[1]))["rows"]
res = {}
for r in rows:
    md = r.get("content") or ""
    res[r["tag"]] = {"url": r["url"], "title": r["title"], "nutrition": nutrition(md), **page(md)}
json.dump(res, open("nutrition_scraped.json", "w"), indent=1)
print(len(res), "parsed;", sum(1 for v in res.values() if v["nutrition"] and "kcal" in v["nutrition"]), "with kcal")
