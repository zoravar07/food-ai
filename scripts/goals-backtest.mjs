// Goals backtest: change each Goals setting, rebuild the plan, confirm the plan moved the right way.
// Prints PASS, WEAK (right direction, small) or FAIL per setting with the numbers. Only FAIL fails the run.
// Calorie and protein settings are limited by the £65 cap (upward) and the fixed portions (downward), so they
// are judged on direction and reported with the size of the move.
import { calculateTargets, withOverrides } from "../src/lib/macroEngine.js";
import { generateWeek, excludeDisliked, spiceOf, rareUsedIn, planHomeMeals } from "../src/lib/mealPlanner.js";
import { normaliseSettings, plannerSettings, withHomePerWeek, nextWeekday } from "../src/lib/settings.js";
import { buildGroceryList } from "../src/lib/groceryListGenerator.js";
import { homePlanOptions, windowFrom } from "../src/lib/homeStock.js";
import { daysFrom } from "../src/lib/weeks.js";
import { ZONES, eatenAtFor } from "../src/lib/foodTime.js";

const N = Number(process.env.N || 8);
const base = { age: 19, height_cm: 185, weight_kg: 72.5, sex: "male", training_days: 5, goal: "recomp" };
const blockedBase = excludeDisliked(["corn", "peas"]);
const STARTS = ["2027-01-05", "2027-01-08", "2027-01-12"];
const rows = [];
let fails = 0;
const report = (name, status, note) => { rows.push([name, status, note]); if (status === "FAIL") fails++; };
const avg = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const r1 = (x) => Math.round(x * 10) / 10;

function weeks(profile, { overrides = {}, budget = 65, blocked = blockedBase, settings = {}, extra = {} } = {}) {
  const tg = withOverrides(calculateTargets(profile), overrides);
  const out = [];
  for (let i = 0; i < N; i++) {
    const st = STARTS[i % 3];
    const s = plannerSettings(normaliseSettings(settings, budget));
    const w = generateWeek(tg, budget, 30, { blocked, days: daysFrom(st), settings: s, ...extra });
    out.push({ w, cost: buildGroceryList(w).weeklyCost, tg });
  }
  return out;
}
const dayAvg = (runs, k) => avg(runs.map((r) => avg(r.w.map((d) => d.totals[k]))));
const cookedMeals = (w) => w.flatMap((d) => d.meals.filter((m) => !m.eatOut && !m.notPlanned && ["Lunch", "Dinner"].includes(m.slot)).map((m) => ({ day: d.day, m })));
const weekend = (d) => d === "Sat" || d === "Sun";

// direction tests: low vs high, plan average kcal or protein
function direction(name, key, lo, hi, minClear, runLo, runHi) {
  const a = dayAvg(runLo, key), b = dayAvg(runHi, key);
  const moved = b - a;
  const t = `${key} ${r1(a)} -> ${r1(b)} (${moved >= 0 ? "+" : ""}${r1(moved)}); targets ${runLo[0].tg.targetKcal}/${runLo[0].tg.protein} -> ${runHi[0].tg.targetKcal}/${runHi[0].tg.protein}`;
  report(name, moved <= 0 ? "FAIL" : moved >= minClear ? "PASS" : "WEAK", `${lo} -> ${hi}: ${t}`);
}

direction("Weight", "kcal", "60 kg", "90 kg", 15, weeks({ ...base, weight_kg: 60 }), weeks({ ...base, weight_kg: 90 }));
direction("Training days", "kcal", "2 days", "6 days", 15, weeks({ ...base, training_days: 2 }), weeks({ ...base, training_days: 6 }));
direction("Goal", "kcal", "cut", "bulk", 50, weeks({ ...base, goal: "cut" }), weeks({ ...base, goal: "bulk" }));
direction("Pinned calories", "kcal", "2000", "3200", 50, weeks(base, { overrides: { kcal: 2000 } }), weeks(base, { overrides: { kcal: 3200 } }));
direction("Pinned protein", "protein", "140 g", "200 g", 5, weeks(base, { overrides: { protein: 140 } }), weeks(base, { overrides: { protein: 200 } }));

// budget: the basket cost follows the cap and never passes it. Below the cheapest week the fixed portions allow
// (about £58) no plan can fit, so that case is reported as a limit, not a failure.
{
  const lo = weeks(base, { budget: 65 }), hi = weeks(base, { budget: 80 });
  const cLo = avg(lo.map((r) => r.cost)), cHi = avg(hi.map((r) => r.cost));
  const over = [...lo.filter((r) => r.cost > 65 + 0.01), ...hi.filter((r) => r.cost > 80 + 0.01)].length;
  report("Budget", over ? "FAIL" : cHi - cLo >= 3 ? "PASS" : cHi > cLo ? "WEAK" : "FAIL", `£65 -> £80: basket £${r1(cLo)} -> £${r1(cHi)}; weeks over their cap: ${over}`);
  const floor = weeks(base, { budget: 55 });
  const cF = floor.map((r) => r.cost), overF = cF.filter((c) => c > 55 + 0.01).length;
  report("Budget floor", overF ? "WEAK" : "PASS", `£55: cheapest week the portions allow is about £${r1(Math.min(...cF))} to £${r1(Math.max(...cF))}; ${overF}/${floor.length} weeks cannot fit`);
}

// cook time
function cookTest(name, wkend, key, val, rule) {
  const runs = weeks(base, { settings: { [key]: val } });
  let bad = 0, n = 0;
  runs.forEach((r) => cookedMeals(r.w).forEach(({ day, m }) => { if (weekend(day) === wkend) { n++; if (!rule(m.time)) bad++; } }));
  report(name, bad ? "FAIL" : n ? "PASS" : "FAIL", `${key} ${val}: ${n} cooked meals checked, ${bad} outside the limit`);
}
cookTest("Cook time, weeknight longest", false, "cookWeeknight", 15, (t) => t <= 15);
cookTest("Cook time, weekend longest", true, "cookWeekend", 20, (t) => t <= 20);
cookTest("Cook time, weeknight shortest", false, "cookMinWeeknight", 12, (t) => t >= 12);
cookTest("Cook time, weekend shortest", true, "cookMinWeekend", 12, (t) => t >= 12);
{
  const d = normaliseSettings({}, 65);
  report("Cook time default", d.cookWeeknight === 30 && d.cookWeekend === 30 && d.cookMinWeeknight === 0 ? "PASS" : "FAIL", `defaults ${d.cookWeeknight}/${d.cookWeekend} min, minimums ${d.cookMinWeeknight}/${d.cookMinWeekend}`);
}

// meals I plan
{
  const runs = weeks(base, { settings: { slots: { Lunch: false } } });
  const bad = runs.filter((r) => !r.w.every((d) => d.meals.find((m) => m.slot === "Lunch")?.notPlanned)).length;
  report("Meals I plan", bad ? "FAIL" : "PASS", `lunch off: ${runs.length - bad}/${runs.length} weeks left every lunch open`);
}
// spice
{
  const runs = weeks(base, { settings: { spice: 1 } });
  const hot = runs.flatMap((r) => cookedMeals(r.w)).filter(({ m }) => spiceOf(m) > 1).length;
  report("Spice", hot ? "FAIL" : "PASS", `mild only: ${hot} hotter meals planned`);
}
// repeats
{
  const runs = weeks(base, { settings: { repeatDays: 5 } });
  let bad = 0;
  runs.forEach((r) => {
    const seq = r.w.flatMap((d, di) => d.meals.filter((m) => !m.eatOut && ["Lunch", "Dinner"].includes(m.slot)).map((m) => ({ di, id: m.id })));
    for (let a = 0; a < seq.length; a++) for (let b = a + 1; b < seq.length; b++) if (seq[a].id === seq[b].id && seq[b].di - seq[a].di <= 4) bad++;
  });
  report("Repeats", bad ? "FAIL" : "PASS", `no repeat within 5 days: ${bad} repeats`);
}
// once in a while
{
  const rare = ["gnocchi", "gochujang"];
  const on = weeks(base, { settings: {} }).length && Array.from({ length: N }, (_, i) => generateWeek(calculateTargets(base), 65, 30, { blocked: blockedBase, days: daysFrom(STARTS[i % 3]), settings: { ...normaliseSettings({}, 65), rareDue: true } }));
  const off = Array.from({ length: N }, (_, i) => generateWeek(calculateTargets(base), 65, 30, { blocked: blockedBase, days: daysFrom(STARTS[i % 3]), settings: { ...normaliseSettings({}, 65), rareDue: false } }));
  const usedOn = on.filter((w) => rareUsedIn(w, rare).length > 0).length, usedOff = off.filter((w) => rareUsedIn(w, rare).length > 0).length;
  report("Once in a while", usedOff === 0 && usedOn === N ? "PASS" : "FAIL", `due: ${usedOn}/${N} weeks had one; not due: ${usedOff}/${N}`);
}
// won't eat
{
  const blocked = excludeDisliked(["corn", "peas", "chicken_breast"]);
  const runs = weeks(base, { blocked });
  const hit = runs.filter((r) => r.w.some((d) => d.meals.some((m) => (m.items || []).some(([id]) => id === "chicken_breast")))).length;
  const free = weeks(base).filter((r) => r.w.some((d) => d.meals.some((m) => (m.items || []).some(([id]) => id === "chicken_breast")))).length;
  report("Won't eat", hit ? "FAIL" : "PASS", `chicken blocked: in ${hit}/${N} weeks (in ${free}/${N} weeks when allowed)`);
}
// home meals a week
{
  const V = [{ id: "bc", name: "Butter chicken", kind: "main", kcal: 380, protein: 20, carbs: 30, fat: 18 }];
  const home = { varieties: V, counts: { bc: 20 }, perWeek: 3 };
  const n = (k) => planHomeMeals(withHomePerWeek(home, normaliseSettings({ homePerWeek: k }, 65)), daysFrom("2027-01-05")).length;
  report("Home meals a week", n(1) === 1 && n(5) === 5 ? "PASS" : "FAIL", `asked 1 -> ${n(1)}, asked 5 -> ${n(5)}`);
}
// start date (home window)
{
  const home = { loaded: true, needsSetup: false, varieties: [{ id: "bc", name: "Butter chicken", kind: "main", kcal: 380, protein: 20, carbs: 30, fat: 18 }], ledger: [{ variety_id: "bc", delta: 20, reason: "seed", log_date: "2027-01-01" }] };
  const early = homePlanOptions(home, { today: "2027-01-05", window: windowFrom("2027-01-05"), weekStart: "2027-01-05" });
  const late = homePlanOptions(home, { today: "2027-01-05", window: windowFrom("2027-03-01"), weekStart: "2027-01-05" });
  report("Start date", early && !late ? "PASS" : "FAIL", `start 5 Jan: home meals ${early ? "planned" : "none"}; start 1 Mar: ${late ? "planned" : "none this week"}`);
}
// delivery day
{
  const ok = nextWeekday("Tue", "2027-01-05") === "2027-01-05" && nextWeekday("Tue", "2027-01-06") === "2027-01-12" && nextWeekday("Sun", "2027-01-05") === "2027-01-10";
  const wk = daysFrom("2027-01-10")[0] === "Sun";
  report("Delivery day", ok && wk ? "PASS" : "FAIL", `Sunday delivery starts the week on ${daysFrom("2027-01-10")[0]}`);
}
// where am I
{
  const day = "2027-01-05";
  const times = ZONES.map((z) => eatenAtFor(day, z).toISOString());
  report("Where am I", new Set(times).size > 1 ? "PASS" : "FAIL", `${ZONES.length} zones give ${new Set(times).size} different eating times for one day`);
}

const wName = Math.max(...rows.map((r) => r[0].length));
console.log(`Goals backtest (${N} weeks per case)`);
rows.forEach(([n, s, t]) => console.log(`  ${s.padEnd(4)}  ${n.padEnd(wName)}  ${t}`));
const c = (s) => rows.filter((r) => r[1] === s).length;
console.log(`\n${c("PASS")} pass, ${c("WEAK")} weak, ${fails} fail`);
process.exit(fails ? 1 : 0);
