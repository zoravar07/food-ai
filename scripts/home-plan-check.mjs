// Home meals in the planner and the freezer pacing. Runs as part of `npm run check`.
// A home meal is two dishes + two parathas (one dish + sweet potato when no veg fits); never two dishes of one
// family, never two meats; rice/naan after the parathas; paced so the stock lasts to the end of March.
import { calculateTargets } from "../src/lib/macroEngine.js";
import { generateWeek, excludeDisliked, planHomeMeals, reconcileHomeMeals, proteinCounts } from "../src/lib/mealPlanner.js";
import { buildGroceryList } from "../src/lib/groceryListGenerator.js";
import { daysFrom } from "../src/lib/weeks.js";
import { SEED, windowFrom, dietOf, familyOf, homePlanOptions, projectStock, runOutWarnings, addDays, countsOf, DEFAULT_WINDOW } from "../src/lib/homeStock.js";

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("  FAIL: " + m); } };
const V = SEED.map((s, i) => ({ ...s, id: "v" + i }));
const byId = Object.fromEntries(V.map((v) => [v.id, v]));
const ledger0 = V.map((v) => ({ variety_id: v.id, delta: v.count, reason: "start", log_date: "2027-01-11" }));
const tg = calculateTargets({ age: 19, height_cm: 185, weight_kg: 72.5, sex: "male", training_days: 5, goal: "recomp" });
const days = daysFrom("2027-01-11");
const base = { blocked: excludeDisliked(["corn", "peas"]), days };
const sum = (a) => a.reduce((x, y) => x + y, 0);

// ---- tags
ok(dietOf(byId.v0) === "meat" && dietOf(byId.v4) === "veg" && dietOf(byId.v6) === "veg", "meat/veg tags");
ok(familyOf(byId.v0) === familyOf(byId.v4), "butter chicken and butter paneer share a family");
ok(familyOf(byId.v1) === familyOf(byId.v2), "the two keemas share a family");
ok(new Set([familyOf(byId.v3), familyOf(byId.v5), familyOf(byId.v6), familyOf(byId.v0), familyOf(byId.v1)]).size === 5, "the rest are their own family");

// ---- one meal's rules (checked on every meal this file builds)
const mealRules = (m, where) => {
  const dishes = m.packets.filter((k) => byId[k.varietyId].kind !== "carb").map((k) => byId[k.varietyId]);
  ok(dishes.length >= 1 && dishes.length <= 2, `${where}: ${dishes.length} dishes`);
  ok(new Set(dishes.map(familyOf)).size === dishes.length, `${where}: two dishes of one family (${m.name})`);
  ok(dishes.filter((d) => dietOf(d) === "meat").length <= 1 || dishes.every((d) => dietOf(d) === "veg") === false && dishes.filter((d) => dietOf(d) === "meat").length <= 1, `${where}: meat + meat (${m.name})`);
  if (dishes.length === 1 && dietOf(dishes[0]) === "meat") ok(m.side === "sweet_potato" && m.items.some(([id]) => id === "sweet_potato"), `${where}: one meat dish without a sweet potato side`);
  const par = m.packets.find((k) => byId[k.varietyId].kind === "carb");
  if (par) ok(par.n === 2 && m.carb === "parathas", `${where}: parathas come two at a time`);
  else ok((m.carb === "rice" && m.items.some(([id]) => id === "rice")) || (m.carb === "naan" && m.items.some(([id]) => id === "naan")), `${where}: carb after parathas is rice or naan on the list`);
  const mac = m.packets.reduce((s, k) => s + byId[k.varietyId].kcal * k.n, 0);
  ok(m.kcal >= Math.round(mac) && m.kcal <= Math.round(mac) + 700, `${where}: kcal ${m.kcal} is the sum of the parts (${Math.round(mac)} + carb/side)`);
};

// ---- first week
const opt = homePlanOptions({ loaded: true, needsSetup: false, varieties: V, ledger: ledger0 }, { today: "2027-01-11" });
ok(opt && opt.perWeek === 3, "default is 3 home meals a week");
let p = planHomeMeals(opt, days);
ok(p.length === 3, `3 home meals in the first week, got ${p.length}`);
ok(new Set(p.map((x) => x.day)).size === p.length, "one home meal a day at most");
p.forEach((x) => mealRules(x.meal, "week 1"));
ok(p.every((x) => x.meal.packets.length === 3 && x.meal.carb === "parathas"), "first week: 2 dishes + 2 parathas");
ok(planHomeMeals({ ...opt, counts: {} }, days).length === 0, "empty freezer plans none");
ok(planHomeMeals({ ...opt, counts: { v7: 9 } }, days).length === 0, "parathas alone are never a meal");

// ---- pacing: walk every week 11 Jan to 31 Mar the way the app does (plan, eat, re-pace)
{
  const counts = { ...countsOf(ledger0) };
  const seen = { rice: 0, naan: 0, sweet: 0, meals: 0, parathaMeals: 0 };
  let lastWithParathas = null;
  for (let w = 0; w < 12; w++) {
    const start = addDays("2027-01-11", w * 7);
    if (start > DEFAULT_WINDOW.end) break;
    const led = V.map((v) => ({ variety_id: v.id, delta: counts[v.id], reason: "start", log_date: start }));
    const o = homePlanOptions({ loaded: true, needsSetup: false, varieties: V, ledger: led }, { today: start, weekStart: start });
    if (!o) break;
    const placed = planHomeMeals(o, daysFrom(start));
    ok(placed.length <= 3, `pacing week ${w + 1}: ${placed.length} meals`);
    placed.forEach((x) => {
      mealRules(x.meal, `pacing week ${w + 1}`);
      x.meal.packets.forEach((k) => { counts[k.varietyId] -= k.n; ok(counts[k.varietyId] >= 0, `pacing week ${w + 1}: ${byId[k.varietyId].name} went negative`); });
      seen.meals++;
      if (x.meal.carb === "rice") seen.rice++; else if (x.meal.carb === "naan") seen.naan++; else { seen.parathaMeals++; lastWithParathas = start; }
      if (x.meal.side) seen.sweet++;
    });
  }
  const left = sum(Object.entries(counts).filter(([id]) => byId[id].kind !== "carb").map(([, n]) => n));
  ok(seen.meals >= 30, `pacing: ${seen.meals} home meals over the window (want 30+)`);
  ok(seen.rice > 0 && seen.naan > 0, `pacing: rice ${seen.rice}, naan ${seen.naan} after the parathas (both expected)`);
  ok(Math.abs(seen.rice - seen.naan) <= 1, `pacing: rice and naan alternate (${seen.rice}/${seen.naan})`);
  ok(seen.parathaMeals === 5, `pacing: 10 parathas make 5 meals, got ${seen.parathaMeals}`);
  console.log(`pacing: ${seen.meals} home meals 11 Jan to 31 Mar (${seen.parathaMeals} with parathas, ${seen.rice} rice, ${seen.naan} naan, ${seen.sweet} one-dish + sweet potato) | dishes left at the end ${left}`);
}

// ---- projection and warnings
{
  const pr = projectStock({ varieties: V, ledger: ledger0, today: "2027-01-11" });
  ok(pr.lastsToEnd, "default stock lasts to the end of March");
  ok(pr.parathasOutAt && pr.parathasOutAt <= "2027-02-15", `parathas run out ${pr.parathasOutAt}`);
  const w1 = runOutWarnings({ varieties: V, ledger: ledger0, today: pr.parathasOutAt ? addDays(pr.parathasOutAt, -10) : "2027-02-01" });
  ok(w1.some((x) => x.name === "Parathas"), "warns two weeks before the parathas run out");
  const day1 = runOutWarnings({ varieties: V, ledger: ledger0, today: "2027-01-11" });
  ok(day1.length === 1 && day1[0].name === "Parathas", "day one: only the parathas (10 make 5 meals, under two weeks) are flagged");
  // less stock: the run-out date moves and is reported
  const short = ledger0.map((l) => ({ ...l, delta: Math.round(l.delta / 3) }));
  const ps = projectStock({ varieties: V, ledger: short, today: "2027-01-11" });
  ok(ps.meals < pr.meals, "fewer packets: fewer home meals planned");
  // an off-plan snack (counts change) re-paces the same way
  const after = [...ledger0, { variety_id: "v0", delta: -5, reason: "eaten", log_date: "2027-01-20" }];
  const pa = projectStock({ varieties: V, ledger: after, today: "2027-01-21" });
  ok(pa.left.v0 >= 0, "a removed packet never makes a count negative in the projection");
}

// ---- reconcile: stock eaten off-plan after the week was planned
{
  const o = { ...opt };
  let w = generateWeek(tg, 65, 24, { ...base, home: o });
  const homes = () => w.flatMap((d) => d.meals).filter((m) => m.home);
  ok(homes().length === 3, `generated week has ${homes().length} home meals`);
  const firstDish = homes()[1].packets.find((k) => byId[k.varietyId].kind !== "carb").varietyId;
  const short = { ...o, counts: { ...o.counts, [firstDish]: 0 } };
  const r = reconcileHomeMeals(w, short, tg, { fromDay: 0, blocked: base.blocked });
  ok(r.notes.length >= 1, "a planned home meal whose dish ran out is swapped and reported");
  const need = {};
  r.week.flatMap((d) => d.meals).filter((m) => m.home).forEach((m) => m.packets.forEach((k) => { need[k.varietyId] = (need[k.varietyId] || 0) + k.n; }));
  Object.entries(need).forEach(([id, n]) => ok(n <= (short.counts[id] || 0), `after reconcile ${byId[id].name} needs ${n}, has ${short.counts[id] || 0}`));
  r.week.flatMap((d) => d.meals).filter((m) => m.home).forEach((m) => mealRules(m, "reconciled"));
  // a meal already logged is never touched
  const day0 = w[1].day;
  const logged = reconcileHomeMeals(w, { ...o, counts: {} }, tg, { isLogged: (d, s) => d === day0 });
  const still = logged.week.find((d) => d.day === day0).meals.filter((m) => m.home);
  const was = w.find((d) => d.day === day0).meals.filter((m) => m.home);
  ok(still.length === was.length && still.every((m, i) => m.name === was[i].name), "a logged home meal is left alone");
  // nothing left at all: every unlogged home meal becomes a cooked meal, and the list follows
  const none = reconcileHomeMeals(w, { ...o, counts: {} }, tg, { blocked: base.blocked });
  ok(!none.week.flatMap((d) => d.meals).some((m) => m.home), "no stock: no home meal survives");
  none.week.forEach((d) => d.meals.forEach((m) => ok(!(m.eatOut && m.home), "no stock: no eat-out placeholder left behind")));
}


// ---- one app-wide start date
{
  ok(windowFrom(null, null).start === "2027-01-11" && windowFrom(null, null).end === "2027-03-31", "default start is 11 Jan, end 31 Mar");
  ok(windowFrom("2027-02-01", { start: "2027-01-20", end: "2027-03-20" }).start === "2027-02-01", "the Goals start date wins over an old Freezer first day");
  ok(windowFrom(null, { start: "2027-01-20", end: "2027-03-20" }).start === "2027-01-20", "an old Freezer first day is read until it is moved over");
  ok(windowFrom("2027-02-01", { end: "2027-03-20" }).end === "2027-03-20", "the end date stays with the Freezer");
  const h = { loaded: true, needsSetup: false, varieties: V, ledger: ledger0 };
  ok(!homePlanOptions(h, { today: "2027-01-01", window: windowFrom("2027-02-01", null), weekStart: "2027-01-05" }), "no home meals in a week that ends before the start date");
  ok(homePlanOptions(h, { today: "2027-01-01", window: windowFrom("2027-01-01", null), weekStart: "2027-01-05" })?.perWeek === 3, "start date today: home meals plan straight away");
}

// ---- whole weeks through the planner: structure, list, cost, macros
const N = Number(process.env.N || 40);
const cost = [], till = [], kcal = [], prot = [];
let riceWeeks = 0, structureBad = 0;
for (let i = 0; i < N; i++) {
  // alternate stock states: full freezer, parathas gone (rice/naan), only meat left (sweet potato)
  const state = i % 3;
  const counts = { ...countsOf(ledger0) };
  if (state >= 1) counts.v7 = 0;
  if (state === 2) { counts.v4 = 0; counts.v5 = 0; counts.v6 = 0; }
  const led = V.map((v) => ({ variety_id: v.id, delta: counts[v.id], reason: "start", log_date: "2027-02-01" }));
  const o = homePlanOptions({ loaded: true, needsSetup: false, varieties: V, ledger: led }, { today: "2027-02-01", weekStart: "2027-02-01" });
  const dd = daysFrom("2027-02-01");
  const w = generateWeek(tg, 65, 40, { ...base, days: dd, home: o });
  const homes = w.flatMap((d) => d.meals.filter((m) => m.home));
  ok(homes.length >= 1 && homes.length <= 3, `week ${i}: ${homes.length} home meals`);
  w.forEach((d) => ok(d.meals.filter((m) => m.home).length <= 1, `week ${i}: two home meals on ${d.day}`));
  homes.forEach((m) => mealRules(m, `week ${i}`));
  const g = buildGroceryList(w);
  const ids = new Set(g.items.map((x) => x.id));
  if (state >= 1) { homes.forEach((m) => m.items.forEach(([id]) => ok(ids.has(id), `week ${i}: ${id} for a home meal is not on the list`))); if (homes.some((m) => m.carb !== "parathas")) riceWeeks++; }
  if (homes.some((m) => m.side)) ok(ids.has("sweet_potato"), `week ${i}: sweet potato missing from the list`);
  ok(g.weeklyCost <= 65.0001, `week ${i}: £${g.weeklyCost} over the cap`);
  cost.push(g.weeklyCost); till.push(g.estimatedTotal);
  const cooked = w.flatMap((d) => d.meals).filter((m) => !m.eatOut && ["Lunch", "Dinner"].includes(m.slot));
  ok(cooked.length === 14 - homes.length, `week ${i}: ${cooked.length} cooked lunches and dinners with ${homes.length} home`);
  if (homes.length === 3) {
    const pc = proteinCounts(w);
    const bad = (pc.chicken_breast || 0) > 2 || (pc.beef_mince_5 || 0) > 2 || (pc.qp_burger || 0) !== 2 || (pc.salmon || 0) > 1 || (pc.prawns || 0) > 1 || (pc.eggs || 0) > 3;
    if (bad) { structureBad++; console.log("  structure", JSON.stringify(pc)); }
  }
  w.forEach((d) => { const t = d.totals || {}; kcal.push(t.kcal || 0); prot.push(t.protein || 0); });
  // eaten-out placeholders must not be reported as cooked; macros of home meals are counted in totals
  w.forEach((d) => { const hm = d.meals.filter((m) => m.home); if (hm.length) ok((d.totals?.kcal || 0) >= hm.reduce((s, m) => s + m.kcal, 0) - 1, `week ${i}: ${d.day} total excludes the home meal`); });
}
ok(structureBad === 0, `${structureBad} weeks broke the 3 home + 11 cooked structure`);
ok(riceWeeks > 0, "rice or naan weeks were exercised");
const avg = (a) => Math.round(sum(a) / a.length);
cost.sort((a, b) => a - b); till.sort((a, b) => a - b);
console.log(`home plan: ${N} weeks | weekly cost median £${cost[Math.floor(N / 2)].toFixed(2)} (max £${cost[N - 1].toFixed(2)}) | till median £${till[Math.floor(N / 2)].toFixed(2)} (max £${till[N - 1].toFixed(2)}) | avg ${avg(kcal)} kcal, ${avg(prot)}g protein a day`);
console.log(fails ? `${fails} FAILURES` : "home plan: all rules held");
process.exit(fails ? 1 : 0);
