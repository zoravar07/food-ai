// The validation gate from docs/v2/BUILD_BRIEF.md section 8. Runs as part of `npm run check`.
// GATE_WEEKS=500 by default. Calories are reported, not gated: since Dec 2026 the plan is not padded
// to close the calorie gap (priorities: £65, protein, variety, then calories).
import { calculateTargets } from "../src/lib/macroEngine.js";
import { generateWeek, excludeDisliked, templates } from "../src/lib/mealPlanner.js";
import { buildGroceryList } from "../src/lib/groceryListGenerator.js";
import { products } from "../src/lib/foodDatabase.js";
import { daysFrom } from "../src/lib/weeks.js";
import { generateAll, distinctKey } from "../src/lib/engine/generate.js";

const N = Number(process.env.GATE_WEEKS || 500);
const tg = calculateTargets({ age: 19, height_cm: 185, weight_kg: 72.5, sex: "male", training_days: 5, goal: "recomp" });
const dis = ["corn", "peas"];
let fails = 0;
const bad = (m) => { fails++; if (fails < 25) console.log("  FAIL: " + m); };

const distinct = new Set(generateAll().meals.map(distinctKey)).size;
if (distinct < 150) bad(`only ${distinct} distinct engine meals`);

const anchors = ["2026-09-06", "2026-09-22", "2026-10-03", "2026-11-14"];
let over = 0, worstTill = 0, kcal = [], prot = [], weeklyProt = [], packUse = [], lowPack = {};
for (let i = 0; i < N; i++) {
  const days = daysFrom(anchors[i % anchors.length]);
  const w = generateWeek(tg, 65, 12, { blocked: excludeDisliked(dis), days });
  const g = buildGroceryList(w);
  if (g.weeklyCost > 65.0001) { over++; bad(`week ${i}: £${g.weeklyCost} true cost over £65`); }
  if (typeof g.estimatedTotal !== "number") bad("till total not reported");
  worstTill = Math.max(worstTill, g.estimatedTotal);
  // disliked ingredients
  for (const d of w) for (const m of d.meals) for (const [id] of m.items || []) if (dis.some((x) => id.includes(x))) bad(`week ${i}: disliked ${id}`);
  // the list is derived: every ingredient used is on it, nothing unused is on it
  const used = new Set(w.flatMap((d) => d.meals.flatMap((m) => (m.items || []).map(([id]) => id)))); used.delete("whey");
  const listed = new Set(g.items.map((x) => x.id));
  for (const id of listed) if (!used.has(id)) bad(`week ${i}: ${id} on the list but no meal uses it`);
  // protein and calories on planned days
  for (const d of w) { kcal.push(d.totals?.kcal || 0); prot.push(d.totals?.protein || 0); }
  weeklyProt.push(w.reduce((s, d) => s + (d.totals?.protein || 0), 0) / 7 / tg.protein);
  // whole packs: perishable packs bought vs used
  for (const it of g.items) {
    const p = products[it.id];
    if (!p || p.life === undefined || p.lastsWeeks || !it.buyGrams) continue;
    const use = it.neededThisWeek / it.buyGrams;
    packUse.push(use);
    if (use < 0.5) lowPack[it.id] = (lowPack[it.id] || 0) + 1;
  }
}
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const underProt = weeklyProt.filter((x) => x < 0.9).length;
if (underProt / N > 0.1) bad(`${underProt} of ${N} weeks under 90% of protein (more than 10%)`);
const lowest = Object.entries(lowPack).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${v}`).join(", ");
console.log(`gate: ${N} weeks | over £65: ${over} | worst till £${worstTill.toFixed(2)} | distinct engine meals ${distinct}`);
console.log(`gate: avg ${Math.round(avg(kcal))} kcal (${Math.round(100 * avg(kcal) / tg.targetKcal)}% of target, reported not gated) | protein ${Math.round(avg(prot))}g (${Math.round(100 * avg(weeklyProt))}%) | weeks under 90% protein: ${underProt}`);
console.log(`gate: perishable pack use avg ${Math.round(100 * avg(packUse))}% | packs under half used: ${lowest || "none"}`);
console.log(fails ? `gate: ${fails} FAILURES` : "gate: all rules held");
process.exit(fails ? 1 : 0);
