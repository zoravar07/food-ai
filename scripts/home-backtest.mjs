// Backtest: first shop on the start date through 31 March with the real freezer stock, week by week.
// Each week is planned the way the app plans it (paced from the stock that is left), eaten, and the shop checked.
// Prints pass/fail with numbers for each promise. Runs as part of `npm run check`.
import { calculateTargets } from "../src/lib/macroEngine.js";
import { generateWeek, excludeDisliked } from "../src/lib/mealPlanner.js";
import { generateFirstShop } from "../src/lib/firstShop.js";
import { buildGroceryList } from "../src/lib/groceryListGenerator.js";
import { products } from "../src/lib/foodDatabase.js";
import { daysFrom } from "../src/lib/weeks.js";
import { SEED, homePlanOptions, addDays, dietOf, familyOf, DEFAULT_WINDOW } from "../src/lib/homeStock.js";

const CHAINS = Number(process.env.CHAINS || 10);
const tg = calculateTargets({ age: 19, height_cm: 185, weight_kg: 72.5, sex: "male", training_days: 5, goal: "recomp" });
const blocked = excludeDisliked(["corn", "peas"]);
const V = SEED.map((x, k) => ({ ...x, id: "v" + k }));
const byId = Object.fromEntries(V.map((v) => [v.id, v]));
const START = DEFAULT_WINDOW.start, END = DEFAULT_WINDOW.end;
const res = { paratha: [], rice: [], sweet: [], family: [], stock: [], last: [], till: [] };
const bad = { paratha: 0, rice: 0, sweet: 0, family: 0, stock: 0, last: 0, till: 0 };
const fail = (k, m) => { bad[k]++; if (bad[k] < 4) console.log(`  FAIL [${k}] ${m}`); };

function carry(week, list, owned) {
  const used = {};
  week.forEach((d) => d.meals.forEach((m) => (m.items || []).forEach(([id, q]) => { if (id !== "whey") used[id] = (used[id] || 0) + q; })));
  const next = {};
  for (const id of new Set([...Object.keys(used), ...Object.keys(owned), ...list.items.map((i) => i.id)])) {
    const p = products[id];
    if (!(p && (p.lastsWeeks || p.staple || p.life === undefined || p.freezable)) || p.home) continue;
    const left = (owned[id] || 0) + (list.items.find((i) => i.id === id)?.buyGrams || 0) - (used[id] || 0);
    if (left > 0.5) next[id] = left;
  }
  return next;
}

for (let c = 0; c < CHAINS; c++) {
  let counts = Object.fromEntries(V.map((v) => [v.id, v.count])), owned = {};
  let parathasOut = null, lastHome = null, homeMeals = 0, riceN = 0, naanN = 0, afterParathas = [];
  for (let w = 0; ; w++) {
    const start = addDays(START, w * 7);
    if (start > END) break;
    const days = daysFrom(start);
    const led = V.map((v) => ({ variety_id: v.id, delta: counts[v.id], reason: "start", log_date: start }));
    const home = homePlanOptions({ loaded: true, needsSetup: false, varieties: V, ledger: led }, { today: start, weekStart: start });
    const wk = w === 0 ? generateFirstShop(tg, 65, 30, { blocked, days, home }) : generateWeek(tg, 65, 30, { blocked, days, home, leftovers: owned, steady: true });
    const list = buildGroceryList(wk, owned);
    const need = {};
    wk.forEach((d, di) => d.meals.forEach((m) => {
      if (!m.home) return;
      const date = addDays(start, di);
      homeMeals++; lastHome = date;
      const dishes = m.packets.filter((k) => byId[k.varietyId].kind !== "carb").map((k) => byId[k.varietyId]);
      // family / no meat + meat
      if (new Set(dishes.map(familyOf)).size !== dishes.length) fail("family", `${m.name} on ${date}`);
      if (dishes.filter((x) => dietOf(x) === "meat").length > 1) fail("family", `meat + meat: ${m.name} on ${date}`);
      // sweet potato with a single meat dish
      if (dishes.length === 1 && dietOf(dishes[0]) === "meat") (need.sweet ||= []).push(m);
      // carbs
      const par = m.packets.find((k) => byId[k.varietyId].kind === "carb");
      m.items.forEach(([id, q]) => { need[id] = (need[id] || 0) + q; });
      if (!par) { afterParathas.push({ date, carb: m.carb, week: w, list: null }); if (m.carb === "rice") riceN++; else naanN++; }
      else if (!parathasOut && !(counts[par.varietyId] - 2 >= 2)) parathasOut = date;   // the last paratha meal
      m.packets.forEach((k) => { counts[k.varietyId] -= k.n; if (counts[k.varietyId] < 0) fail("stock", `${byId[k.varietyId].name} ${counts[k.varietyId]} on ${date}`); });
    }));
    // the shop list carries what this week's home meals need
    const need2 = Object.entries(need).filter(([id]) => id !== "sweet");
    need2.forEach(([id, q]) => { const it = list.items.find((i) => i.id === id); const inKitchen = (owned[id] || 0) >= q;   // already bought with an earlier shop (naan and rice keep)
      if (!inKitchen && (!it || it.neededThisWeek + 0.01 < q)) { if (id === "sweet_potato") fail("sweet", `week ${w + 1}: sweet potato not on the list`); else fail("rice", `week ${w + 1}: ${id} (${q}) not on the list`); } });
    if (need.sweet && !list.items.some((i) => i.id === "sweet_potato") && !((owned.sweet_potato || 0) >= 175)) fail("sweet", `week ${w + 1}: one-dish meal without sweet potato on the list`);
    afterParathas.filter((x) => x.week === w).forEach((x) => { x.list = need.rice || need.naan ? true : false; });
    if (w > 0) { res.till.push(list.estimatedTotal); if (list.estimatedTotal > 65.0001) fail("till", `week ${w + 1}: till £${list.estimatedTotal}`); }
    owned = carry(wk, list, owned);
  }
  const allParathasOut = afterParathas[0]?.date;
  // parathas run out around 21 Jan: first meal without them falls 18 Jan to 1 Feb
  res.paratha.push(allParathasOut);
  if (!allParathasOut || allParathasOut < "2027-01-18" || allParathasOut > "2027-02-01") fail("paratha", `first meal without parathas on ${allParathasOut}`);
  // from then on, every home meal has rice or naan, alternating
  const after = afterParathas.filter((x) => x.date >= allParathasOut);
  res.rice.push([riceN, naanN]);
  if (Math.abs(riceN - naanN) > 2 || riceN === 0 || naanN === 0) fail("rice", `rice ${riceN} vs naan ${naanN}`);
  let streak = 0; after.forEach((x, i) => { if (i && x.carb === after[i - 1].carb) streak++; }); if (streak > after.length * 0.6) fail("rice", `rice/naan barely alternate (${streak} repeats of ${after.length})`);
  if (afterParathas.some((x) => !x.list)) fail("rice", "a rice/naan meal with no rice or naan on its week's list");
  res.last.push(lastHome);
  if (!lastHome || lastHome < "2027-03-17" || lastHome > END) fail("last", `last home meal on ${lastHome}`);
  res.stock.push(Math.min(...Object.values(counts)));
  res.family.push(homeMeals);
}
const med = (a) => [...a].sort()[Math.floor(a.length / 2)];
const pct = (k) => (bad[k] ? `FAIL (${bad[k]})` : "PASS");
const tl = [...res.till].sort((a, b) => a - b);
console.log(`backtest: ${CHAINS} runs, first shop ${START} to ${END}, real freezer stock`);
console.log(`  parathas run out: ${pct("paratha")} | first meal without parathas ${res.paratha.sort()[0]} to ${res.paratha.sort().at(-1)} (median ${med(res.paratha)})`);
console.log(`  rice or naan on the list, alternating after that: ${pct("rice")} | rice/naan meals ${res.rice[0].join(" / ")} in run 1`);
console.log(`  sweet potato on the list with every one-meat-dish meal: ${pct("sweet")}`);
console.log(`  family and no meat+meat across ${res.family.reduce((a, b) => a + b, 0)} home meals: ${pct("family")}`);
console.log(`  stock never negative: ${pct("stock")} | lowest count left at the end ${Math.min(...res.stock)}`);
console.log(`  last home meal near 31 Mar: ${pct("last")} | last meals ${res.last.sort()[0]} to ${res.last.sort().at(-1)} (median ${med(res.last)})`);
console.log(`  later shops at or under £65: ${pct("till")} | ${tl.length} shops, median £${tl[Math.floor(tl.length / 2)].toFixed(2)}, worst £${tl.at(-1).toFixed(2)}`);
const total = Object.values(bad).reduce((a, b) => a + b, 0);
process.exit(total ? 1 : 0);
