// The £65 cap is what he pays at the Ocado checkout. The first shop may go over (cupboard stock-up);
// every later shop must come to £65 or less, with the pantry carried over from the weeks before.
import { calculateTargets } from "../src/lib/macroEngine.js";
import { generateWeek, excludeDisliked } from "../src/lib/mealPlanner.js";
import { generateFirstShop, FIRST_SHOP_TILL_MAX } from "../src/lib/firstShop.js";
import { buildGroceryList } from "../src/lib/groceryListGenerator.js";
import { products } from "../src/lib/foodDatabase.js";
import { daysFrom } from "../src/lib/weeks.js";
import { SEED, homePlanOptions, addDays } from "../src/lib/homeStock.js";

const CHAINS = Number(process.env.CHAINS || 12), WEEKS = Number(process.env.WEEKS || 6);
const tg = calculateTargets({ age: 19, height_cm: 185, weight_kg: 72.5, sex: "male", training_days: 5, goal: "recomp" });
const blocked = excludeDisliked(["corn", "peas"]);
let fails = 0;
const bad = (m) => { fails++; if (fails < 20) console.log("  FAIL: " + m); };

/** What is still in the cupboard after a week: bought + owned - used, for things that keep. */
function carry(week, list, owned) {
  const used = {};
  week.forEach((d) => d.meals.forEach((m) => (m.items || []).forEach(([id, q]) => { if (id !== "whey") used[id] = (used[id] || 0) + q; })));
  const next = {};
  for (const id of new Set([...Object.keys(used), ...Object.keys(owned), ...list.items.map((i) => i.id)])) {
    const p = products[id];
    const keeps = p && (p.lastsWeeks || p.staple || p.life === undefined || p.freezable);
    if (!keeps || p.home) continue;
    const bought = list.items.find((i) => i.id === id)?.buyGrams || 0;
    const left = (owned[id] || 0) + bought - (used[id] || 0);
    if (left > 0.5) next[id] = left;
  }
  return next;
}

const tills = [], firsts = [], kc = [], pr = [];
for (let c = 0; c < CHAINS; c++) {
  let owned = {}, start = "2026-09-06";
  for (let w = 0; w < WEEKS; w++) {
    const days = daysFrom(start);
    const wk = w === 0 ? generateFirstShop(tg, 65, 30, { blocked, days }) : generateWeek(tg, 65, 30, { blocked, days, leftovers: owned, steady: true });
    const list = buildGroceryList(wk, owned);
    if (w === 0) { firsts.push(list.estimatedTotal); if (list.estimatedTotal > FIRST_SHOP_TILL_MAX + 0.0001) bad(`chain ${c}: first shop till £${list.estimatedTotal} over £${FIRST_SHOP_TILL_MAX}`); }
    else { tills.push(list.estimatedTotal); if (list.estimatedTotal > 65.0001) bad(`chain ${c} week ${w + 1}: till £${list.estimatedTotal}`); }
    if (w > 0) wk.forEach((d) => { kc.push(d.totals?.kcal || 0); pr.push(d.totals?.protein || 0); });
    owned = carry(wk, list, owned);
  }
}
const s = [...tills].sort((a, b) => a - b), q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
console.log(`till: first shops median £${[...firsts].sort((a, b) => a - b)[Math.floor(firsts.length / 2)].toFixed(2)} | later shops (${s.length}) median £${q(0.5).toFixed(2)}, 90th £${q(0.9).toFixed(2)}, worst £${s[s.length - 1].toFixed(2)}`);
const av = (x) => Math.round(x.reduce((u, v) => u + v, 0) / x.length);
console.log(`till: later shops average ${av(kc)} kcal and ${av(pr)}g protein a day`);
console.log(`till: first shop max £${Math.max(...firsts).toFixed(2)}, later shop max £${Math.max(...tills).toFixed(2)}`);

// ---- the same chains with the freezer: 3 home meals a week paced to the stock, rice/naan/sweet potato bought when needed
{
  const V = SEED.map((x, k) => ({ ...x, id: "v" + k }));
  const htills = [], hk = [], hp = [];
  for (let c = 0; c < Math.max(4, Math.floor(CHAINS / 2)); c++) {
    let owned = {}; const start0 = "2027-01-11";
    let counts = Object.fromEntries(V.map((v) => [v.id, v.count]));
    for (let w = 0; w < WEEKS + 4; w++) {
      const start = addDays(start0, w * 7), days = daysFrom(start);
      const led = V.map((v) => ({ variety_id: v.id, delta: counts[v.id], reason: "start", log_date: start }));
      const home = homePlanOptions({ loaded: true, needsSetup: false, varieties: V, ledger: led }, { today: start, weekStart: start });
      const wk = w === 0 ? generateFirstShop(tg, 65, 30, { blocked, days, home }) : generateWeek(tg, 65, 30, { blocked, days, home, leftovers: owned, steady: true });
      wk.forEach((d) => d.meals.forEach((m) => { if (m.home) m.packets.forEach((k) => { counts[k.varietyId] -= k.n; }); }));
      const list = buildGroceryList(wk, owned);
      if (w > 0) { htills.push(list.estimatedTotal); if (list.estimatedTotal > 65.0001) bad(`home chain ${c} week ${w + 1}: till £${list.estimatedTotal}`); wk.forEach((d) => { hk.push(d.totals?.kcal || 0); hp.push(d.totals?.protein || 0); }); }
      owned = carry(wk, list, owned);
    }
  }
  const hs = [...htills].sort((a, b) => a - b), hq = (p) => hs[Math.min(hs.length - 1, Math.floor(p * hs.length))];
  const avh = (x) => Math.round(x.reduce((u, v) => u + v, 0) / x.length);
  console.log(`till with home meals: later shops (${hs.length}) median £${hq(0.5).toFixed(2)}, 90th £${hq(0.9).toFixed(2)}, worst £${hs[hs.length - 1].toFixed(2)} | avg ${avh(hk)} kcal, ${avh(hp)}g protein a day`);
}
console.log(fails ? `till: ${fails} FAILURES` : "till: every first shop at or under £95 and every later shop at or under £65");
process.exit(fails ? 1 : 0);
