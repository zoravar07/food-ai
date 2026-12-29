// Checks home meals in the planner. Runs as part of `npm run check`.
import { calculateTargets } from "../src/lib/macroEngine.js";
import { generateWeek, excludeDisliked, planHomeMeals } from "../src/lib/mealPlanner.js";
import { buildGroceryList } from "../src/lib/groceryListGenerator.js";
import { daysFrom } from "../src/lib/weeks.js";

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("  FAIL: " + m); } };
const V = [
  { id: "bc", name: "Butter chicken", kind: "main", kcal: 380, protein: 20, carbs: 30, fat: 18 },
  { id: "pp", name: "Palak paneer", kind: "main", kcal: 380, protein: 20, carbs: 30, fat: 18 },
  { id: "dl", name: "Kaali daal", kind: "daal", kcal: 230, protein: 11, carbs: 30, fat: 7 },
  { id: "pr", name: "Parathas", kind: "carb", kcal: 420, protein: 9, carbs: 56, fat: 17 },
];
const tg = calculateTargets({ age: 19, height_cm: 185, weight_kg: 72.5, sex: "male", training_days: 5, goal: "recomp" });
const days = daysFrom("2027-01-11");
const base = { blocked: excludeDisliked(["corn", "peas"]), days };

// planHomeMeals on its own
let p = planHomeMeals({ varieties: V, counts: { bc: 10, pp: 10, dl: 5, pr: 10 }, perWeek: 3.5 }, days);
ok(p.length === 4, `3.5 a week plans 4, got ${p.length}`);
ok(new Set(p.map((x) => x.day)).size === p.length, "one home meal per day at most");
ok(p.every((x) => x.meal.packets.filter((k) => k.varietyId === "bc" || k.varietyId === "pp").length === 1), "exactly one main in each home meal (no two mains together)");
ok(p.every((x) => x.meal.packets.some((k) => k.varietyId === "pr")), "parathas go with each meal while packets last");
p = planHomeMeals({ varieties: V, counts: { bc: 10, pp: 10, dl: 5, pr: 2 }, perWeek: 4 }, days);
ok(p.filter((x) => x.meal.packets.some((k) => k.varietyId === "pr")).length === 2, "parathas only while packets are left");
ok(planHomeMeals({ varieties: V, counts: { bc: 1, pp: 0, dl: 0, pr: 0 }, perWeek: 4 }, days).length === 1, "never plans more mains than the freezer holds");
ok(planHomeMeals({ varieties: V, counts: {}, perWeek: 4 }, days).length === 0, "empty freezer plans none");
ok(planHomeMeals({ varieties: V.filter((v) => v.kind === "carb"), counts: { pr: 9 }, perWeek: 4 }, days).length === 0, "parathas alone are never a meal");

// whole weeks
let cost = [], kcal = [], prot = [];
const N = Number(process.env.N || 40);
for (let i = 0; i < N; i++) {
  const home = { varieties: V, counts: { bc: 12, pp: 12, dl: 6, pr: 10 }, perWeek: 3.5 };
  const w = generateWeek(tg, 65, 40, { ...base, home });
  const homes = w.flatMap((d) => d.meals.filter((m) => m.home));
  ok(homes.length >= 3 && homes.length <= 4, `week ${i}: ${homes.length} home meals`);
  w.forEach((d) => ok(d.meals.filter((m) => m.home).length <= 1, `week ${i}: two home meals on ${d.day}`));
  const g = buildGroceryList(w);
  ok(g.weeklyCost <= 65.0001, `week ${i}: £${g.weeklyCost} over the cap`);
  ok(!w.some((d) => d.meals.some((m) => m.home && m.items.length)), "home meals carry no ingredients");
  cost.push(g.weeklyCost);
  const cooked = w.flatMap((d) => d.meals).filter((m) => !m.eatOut && ["Breakfast", "Lunch", "Dinner"].includes(m.slot)).length;
  ok(cooked <= 18 && cooked >= 16, `week ${i}: ${cooked} cooked meals`);
  // Home meals carry no macros inside the week, so the packets' own come from the plan that placed them.
  const placed = planHomeMeals(home, days);
  w.forEach((d) => { const t = d.totals || {}, h = placed.filter((x) => x.day === d.day).map((x) => x.meal); kcal.push((t.kcal || 0) + h.reduce((s, m) => s + m.kcal, 0)); prot.push((t.protein || 0) + h.reduce((s, m) => s + m.protein, 0)); });
}
const avg = (a) => Math.round(a.reduce((x, y) => x + y, 0) / a.length);
cost.sort((a, b) => a - b);
console.log(`home plan: ${N} weeks | weekly cost median £${cost[Math.floor(N / 2)].toFixed(2)} (max £${cost[N - 1].toFixed(2)}) | avg ${avg(kcal)} kcal, ${avg(prot)}g protein a day including home packets`);
console.log(fails ? `${fails} FAILURES` : "home plan: all rules held");
process.exit(fails ? 1 : 0);
