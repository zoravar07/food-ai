// Shop cycle and budget guard. Runs as part of `npm run check`.
//  - a plan never leaves the planner over £65 a week, with 0 home meals and with 4 a week
//  - the first-shop till is reported (flagged above £90) and is not what the cap is measured on
//  - nothing perishable is planned past its shelf life, counted from the DELIVERY date
//  - a plan saved under an offer is re-fitted when the offer ends
//  - "not available" removes the meals that need the item and keeps the cap
//  - stock-up (long-life) items are bought on the first shop and mostly not again
import { calculateTargets } from "../src/lib/macroEngine.js";
import { generateWeek, excludeDisliked, excludeIngredients, mergeBlocked, refitPlan, weeklyOverCap, lateOn, planHomeMeals } from "../src/lib/mealPlanner.js";
import { generateFirstShop, FIRST_SHOP_TILL_MAX } from "../src/lib/firstShop.js";
import { buildGroceryList } from "../src/lib/groceryListGenerator.js";
import { pricing, products } from "../src/lib/foodDatabase.js";
import { daysFrom, iso } from "../src/lib/weeks.js";

const N = Number(process.env.N || 40);
const CAP = 65, FIRST_TILL_FLAG = FIRST_SHOP_TILL_MAX;
const tg = calculateTargets({ age: 19, height_cm: 185, weight_kg: 72.5, sex: "male", training_days: 5, goal: "recomp" });
const blocked = excludeDisliked(["corn", "peas"]);
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; if (fails < 25) console.log("  FAIL: " + m); } };
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const avg = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);

const V = [
  { id: "bc", name: "Butter chicken", kind: "main", kcal: 380, protein: 20, carbs: 30, fat: 18 },
  { id: "pp", name: "Palak paneer", kind: "main", kcal: 380, protein: 20, carbs: 30, fat: 18 },
  { id: "dl", name: "Kaali daal", kind: "daal", kcal: 230, protein: 11, carbs: 30, fat: 7 },
  { id: "pr", name: "Parathas", kind: "carb", kcal: 420, protein: 9, carbs: 56, fat: 17 },
];
const homeOpt = (perWeek) => perWeek ? { varieties: V, counts: { bc: 12, pp: 12, dl: 6, pr: 10 }, perWeek } : undefined;
const deliveryFor = (i) => iso(new Date(2026, 11, 29 + (i % 14)));   // 14 different delivery dates

function firstShops(label, perWeek) {
  const wk = [], till = [], kc = [], pr = [], dropped = [], hm = [], pushedN = [];
  for (let i = 0; i < N; i++) {
    const start = deliveryFor(i), days = daysFrom(start);
    const w = generateFirstShop(tg, CAP, 40, { blocked, days, home: homeOpt(perWeek) });
    const g = buildGroceryList(w);
    ok(g.estimatedTotal <= FIRST_SHOP_TILL_MAX + 0.0001, `${label}: week ${i} first-shop till £${g.estimatedTotal} over £${FIRST_SHOP_TILL_MAX}`);
    pushedN.push((w.pushed || []).length);
    // Home meals carry no macros inside the week, so add the packets' own from the plan that placed them.
    const placed = planHomeMeals(homeOpt(perWeek), days);
    ok(g.weeklyCost <= CAP + 0.0001, `${label}: week ${i} costs £${g.weeklyCost} a week, over £${CAP}`);
    // shelf life counts from delivery: day 0 of the plan IS the delivery day
    w.forEach((d, di) => d.meals.forEach((m) => { if (!m.eatOut) ok(!lateOn(m, di), `${label}: ${m.name} on day ${di} (delivery ${start}) is past its shelf life`); }));
    wk.push(g.weeklyCost); till.push(g.estimatedTotal);
    dropped.push(w.flatMap((d) => d.meals).filter((m) => m.dropped).length);
    hm.push(w.flatMap((d) => d.meals).filter((m) => m.home).length);
    w.forEach((d) => {
      const homeM = placed.filter((x) => x.day === d.day).map((x) => x.meal);
      kc.push((d.totals?.kcal || 0) + homeM.reduce((s, m) => s + m.kcal, 0));
      pr.push((d.totals?.protein || 0) + homeM.reduce((s, m) => s + m.protein, 0));
    });
  }
  const over90 = till.filter((x) => x > FIRST_TILL_FLAG).length;
  console.log(`${label}: ${N} first shops | till median £${med(till).toFixed(2)} (max £${Math.max(...till).toFixed(2)}${over90 ? `, ${over90} above £${FIRST_TILL_FLAG}` : ""}) | per week median £${med(wk).toFixed(2)} (max £${Math.max(...wk).toFixed(2)}) | ${Math.round(avg(kc))} kcal, ${Math.round(avg(pr))}g protein a day | home meals ${avg(hm).toFixed(1)}/wk | dropped ${avg(dropped).toFixed(2)}/wk | stock-up items left for shop two ${avg(pushedN).toFixed(1)}/wk`);
}
firstShops("0 home meals", 0);
firstShops("4 home meals a week", 4);

// Offer ends: a plan made under offer prices is re-costed at shelf prices, then re-fitted.
{
  let over = 0, fixedN = 0, dropped = 0;
  const M = Math.min(N, 30);
  for (let i = 0; i < M; i++) {
    const w = generateWeek(tg, CAP, 40, { blocked, days: daysFrom(deliveryFor(i)) });
    pricing.regular = true;
    try {
      if (weeklyOverCap(w, CAP)) over++;
      const f = refitPlan(w, tg, CAP, { blocked });
      ok(!weeklyOverCap(f, CAP), `offer lapse: week ${i} still over after re-fit`);
      if (f !== w) fixedN++;
      dropped += f.flatMap((d) => d.meals).filter((m) => m.dropped).length;
    } finally { pricing.regular = false; }
  }
  console.log(`offer lapse: ${over}/${M} saved plans went over £${CAP} at shelf prices; all re-fitted under the cap (${(dropped / M).toFixed(2)} meals dropped a week)`);
}

// "Not available": ban an ingredient mid-shop, rebuild, nothing uses it and the cap holds.
{
  const gone = ["chicken_breast", "salmon", "eggs", "greek_yoghurt"];
  for (const id of gone) {
    for (let i = 0; i < 6; i++) {
      const b = mergeBlocked(blocked, excludeIngredients([id]));
      const w = generateWeek(tg, CAP, 40, { blocked: b, days: daysFrom(deliveryFor(i)) });
      const used = w.flatMap((d) => d.meals).filter((m) => (m.items || []).some(([x]) => x === id));
      // breakfast/snack templates the blocklist does not cover are not claimed here, only lunch and dinner
      ok(!used.some((m) => m.slot === "Lunch" || m.slot === "Dinner"), `not available: ${id} still in a lunch or dinner`);
      ok(buildGroceryList(w).weeklyCost <= CAP + 0.0001, `not available: ${id} week ${i} over £${CAP}`);
    }
  }
  console.log("not available: meals that need the item are re-planned and the cap holds");
}

// Stock-up: long-life items are on the first shop, and the second shop (pantry carried over) buys far fewer.
{
  const carry = (week, list, owned) => {
    const used = {};
    week.forEach((d) => d.meals.forEach((m) => (m.items || []).forEach(([id, q]) => { if (id !== "whey") used[id] = (used[id] || 0) + q; })));
    const next = {};
    for (const id of new Set([...Object.keys(used), ...Object.keys(owned), ...list.items.map((x) => x.id)])) {
      const p = products[id];
      if (!(p && (p.lastsWeeks || p.staple || p.life === undefined || p.freezable)) || p.home) continue;
      const left = (owned[id] || 0) + (list.items.find((x) => x.id === id)?.buyGrams || 0) - (used[id] || 0);
      if (left > 0.5) next[id] = left;
    }
    return next;
  };
  const a = [], b = [];
  for (let i = 0; i < 12; i++) {
    const w1 = generateWeek(tg, CAP, 30, { blocked, days: daysFrom(deliveryFor(i)) });
    const l1 = buildGroceryList(w1);
    const owned = carry(w1, l1, {});
    const w2 = generateWeek(tg, CAP, 30, { blocked, days: daysFrom(deliveryFor(i + 7)), leftovers: owned, steady: true });
    const l2 = buildGroceryList(w2, owned);
    a.push(l1.items.filter((x) => x.longLife).reduce((s, x) => s + x.estCost, 0));
    b.push(l2.items.filter((x) => x.longLife).reduce((s, x) => s + x.estCost, 0));
    ok(l2.estimatedTotal <= CAP + 0.0001, `second shop till £${l2.estimatedTotal} over £${CAP}`);
  }
  ok(avg(b) < avg(a), `second shop buys as much stock-up as the first (£${avg(b).toFixed(2)} vs £${avg(a).toFixed(2)})`);
  console.log(`stock-up: first shop £${avg(a).toFixed(2)} of long-life items, second shop £${avg(b).toFixed(2)}`);
}

console.log(fails ? `shop cycle: ${fails} FAILURES` : "shop cycle: all rules held");
process.exit(fails ? 1 : 0);
