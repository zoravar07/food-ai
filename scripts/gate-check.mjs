// The validation gate from docs/v2/BUILD_BRIEF.md section 8. Runs as part of `npm run check`.
// GATE_WEEKS=100 by default. Calories are reported, not gated: since Dec 2026 the plan is not padded
// to close the calorie gap (priorities: £65, protein, variety, then calories).
import { calculateTargets } from "../src/lib/macroEngine.js";
import { generateWeek, excludeDisliked, templates, planHomeMeals } from "../src/lib/mealPlanner.js";
import { buildGroceryList } from "../src/lib/groceryListGenerator.js";
import { products } from "../src/lib/foodDatabase.js";
import { daysFrom } from "../src/lib/weeks.js";
import { generateFirstShop, FIRST_SHOP_TILL_MAX } from "../src/lib/firstShop.js";
import { generateAll, distinctKey } from "../src/lib/engine/generate.js";

const N = Number(process.env.GATE_WEEKS || 100);
const tg = calculateTargets({ age: 19, height_cm: 185, weight_kg: 72.5, sex: "male", training_days: 5, goal: "recomp" });
const dis = ["corn", "peas"];
let fails = 0;
const bad = (m) => { fails++; if (fails < 25) console.log("  FAIL: " + m); };

const distinct = new Set(generateAll().meals.map(distinctKey)).size;
if (distinct < 150) bad(`only ${distinct} distinct engine meals`);

const anchors = ["2026-09-06", "2026-09-22", "2026-10-03", "2026-11-14"];
// Two freezers: nothing in it, and enough stock for 5 home packets a week.
const V = [
  { id: "bc", name: "Butter chicken", kind: "main", kcal: 380, protein: 20, carbs: 30, fat: 18 },
  { id: "pp", name: "Palak paneer", kind: "main", kcal: 380, protein: 20, carbs: 30, fat: 18 },
  { id: "dl", name: "Kaali daal", kind: "daal", kcal: 230, protein: 11, carbs: 30, fat: 7 },
  { id: "pr", name: "Parathas", kind: "carb", kcal: 420, protein: 9, carbs: 56, fat: 17 },
];
const FREEZERS = [
  { name: "empty freezer", home: null },
  { name: "5 home packets", home: { varieties: V, counts: { bc: 12, pp: 12, dl: 6, pr: 10 }, perWeek: 5 } },
];
const result = {}, dropped = {}, planMs = [];
let over = 0, worstTill = 0, kcal = [], packUse = [], lowPack = {};
for (const fz of FREEZERS) {
  const prot = [], weeklyProt = []; dropped[fz.name] = 0;
  for (let i = 0; i < N; i++) {
    const days = daysFrom(anchors[i % anchors.length]);
    const t0 = performance.now();
    const w = generateFirstShop(tg, 65, 12, { blocked: excludeDisliked(dis), days, ...(fz.home ? { home: fz.home } : {}) });
    planMs.push(performance.now() - t0);
    const g = buildGroceryList(w);
    dropped[fz.name] += w.flatMap((d) => d.meals).filter((m) => m.dropped).length;
    if (g.weeklyCost > 65.0001) { over++; bad(`${fz.name} week ${i}: £${g.weeklyCost} true cost over £65`); }
    if (typeof g.estimatedTotal !== "number") bad("till total not reported");
    worstTill = Math.max(worstTill, g.estimatedTotal);
    if (g.estimatedTotal > FIRST_SHOP_TILL_MAX + 0.0001) bad(`${fz.name} week ${i}: first-shop till £${g.estimatedTotal} over £${FIRST_SHOP_TILL_MAX}`);
    for (const d of w) for (const m of d.meals) for (const [id] of m.items || []) if (dis.some((x) => id.includes(x))) bad(`week ${i}: disliked ${id}`);
    const used = new Set(w.flatMap((d) => d.meals.flatMap((m) => (m.items || []).map(([id]) => id)))); used.delete("whey");
    const listed = new Set(g.items.map((x) => x.id));
    for (const id of listed) if (!used.has(id)) bad(`week ${i}: ${id} on the list but no meal uses it`);
    // Home packets carry no macros inside the week, so their protein is added from the plan that placed them.
    const placed = fz.home ? planHomeMeals(fz.home, days) : [];
    const day = w.map((d) => ({
      kcal: (d.totals?.kcal || 0) + placed.filter((x) => x.day === d.day).reduce((s, x) => s + x.meal.kcal, 0),
      protein: (d.totals?.protein || 0) + placed.filter((x) => x.day === d.day).reduce((s, x) => s + x.meal.protein, 0),
    }));
    day.forEach((d) => { kcal.push(d.kcal); prot.push(d.protein); });
    weeklyProt.push(day.reduce((s, d) => s + d.protein, 0) / 7 / tg.protein);
    if (fz.home) { const homes = w.flatMap((d) => d.meals).filter((m) => m.home).length; if (homes !== 5) bad(`5 home packets week ${i}: planned ${homes} home meals`); }
    for (const it of g.items) {
      const p = products[it.id];
      if (!p || p.life === undefined || p.lastsWeeks || !it.buyGrams) continue;
      const use = it.neededThisWeek / it.buyGrams;
      packUse.push(use);
      if (use < 0.5) lowPack[it.id] = (lowPack[it.id] || 0) + 1;
    }
  }
  result[fz.name] = { prot, weeklyProt };
}
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
for (const [name, r] of Object.entries(result)) {
  if (dropped[name] > 0) bad(`${name}: ${dropped[name]} meals were dropped to hold the cap`);
  const underProt = r.weeklyProt.filter((x) => x < 0.9).length;
  if (underProt / N > 0.1) bad(`${name}: ${underProt} of ${N} weeks under 90% of ${tg.protein}g protein (more than 10%)`);
  console.log(`gate [${name}]: protein avg ${Math.round(avg(r.prot))}g a day (${Math.round(100 * avg(r.weeklyProt))}% of ${tg.protein}g) | worst day ${Math.min(...r.prot)}g | dropped meals ${dropped[name]} in ${N} weeks (must be 0) | weeks under 90%: ${underProt} of ${N}`);
}
const lowest = Object.entries(lowPack).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${v}`).join(", ");
console.log(`gate: ${N} weeks x 2 freezers | over £65: ${over} | worst first-shop till £${worstTill.toFixed(2)} (limit £${FIRST_SHOP_TILL_MAX}) | planning time avg ${Math.round(planMs.reduce((a, b) => a + b, 0) / planMs.length)}ms, max ${Math.round(Math.max(...planMs))}ms | distinct engine meals ${distinct}`);
console.log(`gate: avg ${Math.round(avg(kcal))} kcal (${Math.round(100 * avg(kcal) / tg.targetKcal)}% of target, reported not gated)`);
console.log(`gate: perishable pack use avg ${Math.round(100 * avg(packUse))}% | packs under half used: ${lowest || "none"}`);
console.log(fails ? `gate: ${fails} FAILURES` : "gate: all rules held");
process.exit(fails ? 1 : 0);
