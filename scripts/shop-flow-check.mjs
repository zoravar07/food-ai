// The shop flow, start to finish, as pure functions. Runs as part of `npm run check`.
//   1. first shop on day 0, Delivered puts the whole list in Pantry
//   2. "Food lasts until" is the end of the plan
//   3. eat out two meals in week 1: it moves later, the suggested delivery follows
//   4. the next shop: earlier delivery carries the leftover meals, later delivery reports the days Pantry and the
//      freezer cannot cover, and the list is worked out from Pantry
import { calculateTargets } from "../src/lib/macroEngine.js";
import { generateWeek, excludeDisliked, templates } from "../src/lib/mealPlanner.js";
import { generateFirstShop } from "../src/lib/firstShop.js";
import { buildGroceryList } from "../src/lib/groceryListGenerator.js";
import { daysFrom } from "../src/lib/weeks.js";
import { addDays } from "../src/lib/quantities.js";
import { engineState } from "../src/lib/flexApp.js";
import { eatOut } from "../src/lib/weekOps.js";
import { foodLastsUntil, suggestedDelivery, carryPins, bridgeDays, buildBridgeWeek } from "../src/lib/lastsUntil.js";

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("  FAIL: " + m); } };
const tg = calculateTargets({ age: 19, height_cm: 185, weight_kg: 72.5, sex: "male", training_days: 5, goal: "recomp" });
const blocked = excludeDisliked(["corn", "peas"]);
const RUNS = Number(process.env.RUNS || 6);
const START = "2027-01-11";
const kitchenFrom = (list, on) => Object.fromEntries(list.items.filter((i) => i.buyGrams > 0).map((i) => [i.id, { qty: i.buyGrams, boughtOn: on }]));
const stateOf = (plan, kitchen, todayIdx = 0) => engineState({ plan, start: START, dates: plan.map((_, i) => addDays(START, i)), today: todayIdx, pantry: Object.entries(kitchen).map(([id, r]) => ({ ingredient_id: id, quantity: r.qty, purchased_on: r.boughtOn })), logs: {}, targets: tg });

let bridgedMeals = 0, moved = 0, sizes = [], carried = 0, bridged = 0, ledger = [];
for (let r = 0; r < RUNS; r++) {
  const plan = generateFirstShop(tg, 65, 30, { blocked, days: daysFrom(START) });
  const list = buildGroceryList(plan, {});
  const kitchen = kitchenFrom(list, START);       // Delivered: everything on the list goes into Pantry
  const s0 = stateOf(plan, kitchen);
  const base = foodLastsUntil({ plan: s0.plan, start: START, todayIdx: 0, kitchen: s0.kitchen });
  ok(base.date === addDays(START, 6) && base.status === "plan", `run ${r}: a full plan lasts to its last day, got ${base.date} ${base.slot} (${base.status}${base.shortOf ? ", short of " + base.shortOf : ""})`);
  const sugBase = suggestedDelivery(base, START);
  ok(sugBase === addDays(START, 7), `run ${r}: delivery suggested the day after, got ${sugBase}`);

  // eat out two dinners in week 1
  let st = s0, n = 0;
  for (let di = 1; di < 7 && n < 2; di++) {
    const m = st.plan[di].meals.find((x) => x.slot === "Dinner" && !x.eatOut && !x.home);
    if (!m) continue;
    st = eatOut(st, { di, slot: "Dinner" }).state; n++;
  }
  const after = foodLastsUntil({ plan: st.plan, start: START, todayIdx: 0, kitchen: s0.kitchen });
  const later = after.date > base.date || (after.date === base.date && after.slot !== "Dinner") || after.pushed > 0;
  ok(n === 2 && after.pushed >= 1 && (after.date > base.date), `run ${r}: two meals eaten out should push "lasts until" later (${base.date} -> ${after.date} ${after.slot}, ${after.pushed} pushed)`);
  if (after.date > base.date) moved++;
  sizes.push(`${base.date}->${after.date} ${after.slot}`);

  // the next shop arrives earlier than the food runs out: the leftover meals carry
  const early = addDays(START, 6);
  const pins = carryPins({ plan: st.plan, start: START, todayIdx: 0, newStart: early, kitchen: s0.kitchen, lasts: after });
  const canCarry = after.live.some((l) => l.date >= early && l.slot !== "Breakfast" && !l.meal.home && [...templates.lunch, ...templates.dinner].some((t) => t.id === l.meal.id));
  ok(pins.length >= 1 || !canCarry, `run ${r}: an earlier delivery carries the meals still to eat (got ${pins.length})`);
  carried += pins.length;
  const next = generateWeek(tg, 65, 40, { blocked, days: daysFrom(early), steady: true, pins, leftovers: Object.fromEntries(Object.entries(s0.kitchen).map(([id, r2]) => [id, r2.qty])) });
  pins.forEach((p) => {
    const d = next.find((x) => x.day === p.day);
    ok(d && d.meals.find((m) => m.slot === p.slot)?.id === p.templateId, `run ${r}: carried ${p.templateId} kept on ${p.day} ${p.slot}`);
  });

  // the next shop arrives later than the food: Pantry and the freezer fill what they can, the rest is reported
  const late = addDays(suggestedDelivery(after, START), 3);
  const leftover = Object.fromEntries(Object.entries(s0.kitchen).map(([id, r2]) => [id, { ...r2, qty: r2.qty * 0.1 }]));
  const br = bridgeDays({ from: suggestedDelivery(after, START), to: late, kitchen: leftover, freezerMeals: 2 });
  ok(br.days.length === 3, `run ${r}: a 3-day gap is reported as 3 days (got ${br.days.length})`);
  ok(br.days.flatMap((d) => d.meals).filter((m) => m.kind === "freezer").length <= 2, `run ${r}: the freezer is never used past its packets`);
  bridged += br.uncovered.length;
  ok(br.uncovered.length > 0 || br.days.every((d) => d.meals.every((m) => m.kind)), `run ${r}: days nothing covers are listed`);

  // the same gap as real plan days: freezer meals first, then Pantry, a slot nothing can fill is left open
  const V = [{ id: "bc", name: "Butter chicken", kind: "main", kcal: 380, protein: 20, carbs: 30, fat: 18 }, { id: "pp", name: "Palak paneer", kind: "main", kcal: 300, protein: 16, carbs: 14, fat: 20 }, { id: "pr", name: "Parathas", kind: "carb", kcal: 150, protein: 4, carbs: 20, fat: 6 }];
  const from = suggestedDelivery(after, START);
  const none = buildBridgeWeek({ from, to: late, kitchen: {}, home: null });
  ok(none.plan.length === 3 && none.plan.every((d) => d.meals.filter((m) => ["Breakfast", "Lunch", "Dinner"].includes(m.slot)).every((m) => m.uncovered)), `run ${r}: an empty Pantry and freezer leave every slot open`);
  ok(none.uncovered.length === 3, `run ${r}: an empty Pantry and freezer warn on every day (got ${none.uncovered.length})`);
  const rich = buildBridgeWeek({ from, to: late, kitchen: after.leftLive || s0.kitchen, freed: after.freedAll || [], home: { varieties: V, counts: { bc: 3, pp: 3, pr: 10 } } });
  ok(rich.plan.length === 3 && rich.plan.every((d) => d.meals.length === 4 && d.totals.kcal > 0), `run ${r}: gap days are full plan days with macros`);
  ok(rich.homeMeals >= 1 && rich.plan.flatMap((d) => d.meals).filter((m) => m.home).length === rich.homeMeals, `run ${r}: freezer meals come first (${rich.homeMeals})`);
  const used = {}; rich.plan.flatMap((d) => d.meals).filter((m) => m.home).forEach((m) => m.packets.forEach((k) => { used[k.varietyId] = (used[k.varietyId] || 0) + k.n; }));
  ok(Object.entries(used).every(([id, n]) => n <= ({ bc: 3, pp: 3, pr: 10 })[id]), `run ${r}: no more packets than the freezer holds`);
  rich.plan.flatMap((d) => d.meals).filter((m) => m.uncovered).forEach(() => {});
  bridgedMeals += rich.plan.flatMap((d) => d.meals).filter((m) => !m.uncovered && !m.notPlanned && ["Lunch", "Dinner", "Breakfast"].includes(m.slot)).length;
}
ledger.push(`lasts-until moved later in ${moved}/${RUNS} runs after two meals were eaten out (first run: ${sizes[0]})`);
ledger.push(`earlier delivery carried ${carried} leftover meals (${(carried / RUNS).toFixed(1)} a run), all kept on their day`);
ledger.push(`gap days saved as real meals: ${(bridgedMeals / RUNS).toFixed(1)} a run`);
ledger.push(`later delivery: ${bridged} uncovered days reported across ${RUNS} runs`);
console.log(fails ? `shop flow: ${fails} FAILURES` : "shop flow: all checks held");
ledger.forEach((l) => console.log("  " + l));
process.exit(fails ? 1 : 0);
