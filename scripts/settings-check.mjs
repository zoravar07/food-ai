// Every Settings value changes the plan. Runs as part of `npm run check`.
import { calculateTargets } from "../src/lib/macroEngine.js";
import { generateWeek, excludeDisliked, spiceOf, rareUsedIn, templates } from "../src/lib/mealPlanner.js";
import { normaliseSettings, SETTINGS_DEFAULTS, plannerSettings, rareDue, withHomePerWeek, nextWeekday } from "../src/lib/settings.js";
import { planHomeMeals } from "../src/lib/mealPlanner.js";
import { daysFrom } from "../src/lib/weeks.js";

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("  FAIL: " + m); } };
const tg = calculateTargets({ age: 19, height_cm: 185, weight_kg: 72.5, sex: "male", training_days: 5, goal: "recomp" });
const blocked = excludeDisliked(["corn", "peas"]);
const N = Number(process.env.N || 8);
const days = daysFrom("2027-01-05");   // a Tuesday
const mk = (over, i = 0) => generateWeek(tg, 65, 30, { blocked, days: daysFrom(["2027-01-05", "2027-01-08", "2027-01-12"][i % 3]), settings: plannerSettings(normaliseSettings(over, 65), {}) });
const weekend = (d) => d === "Sat" || d === "Sun";
const cooked = (w) => w.flatMap((d) => d.meals.filter((m) => !m.eatOut && ["Breakfast", "Lunch", "Dinner"].includes(m.slot)).map((m) => ({ day: d.day, m })));

// defaults are inert
ok(JSON.stringify(normaliseSettings({}, 65).slots) === JSON.stringify({ Breakfast: true, Lunch: true, Dinner: true }) && normaliseSettings({ cookWeeknight: "x", spice: 9, repeatDays: -4 }, 65).spice === 3, "junk values fall back to defaults");
ok(normaliseSettings({}, 65).spice === 3 && normaliseSettings({}, 65).cookWeeknight === 30, "defaults let everything through");

for (let i = 0; i < N; i++) {
  // cook time: weeknights 15, weekends 40
  let w = mk({ cookWeeknight: 15, cookWeekend: 40 }, i);
  cooked(w).forEach(({ day, m }) => ok(m.time <= (weekend(day) ? 40 : 15), `week ${i}: ${m.name} takes ${m.time} min on ${day}`));
  // spice: mild only
  w = mk({ spice: 1 }, i);
  cooked(w).forEach(({ m }) => ok(spiceOf(m) <= 1, `week ${i}: ${m.name} is spice ${spiceOf(m)} with the limit at mild`));
  // repeats: nothing twice within 5 days
  w = mk({ repeatDays: 5 }, i);
  const seq = w.flatMap((d, di) => d.meals.filter((m) => !m.eatOut && ["Lunch", "Dinner"].includes(m.slot)).map((m) => ({ di, id: m.id, n: m.name })));
  for (let a = 0; a < seq.length; a++) for (let b = a + 1; b < seq.length; b++) if (seq[a].id === seq[b].id && seq[b].di - seq[a].di <= 4) ok(false, `week ${i}: ${seq[a].n} on day ${seq[a].di} and ${seq[b].di} with a 5 day gap (lunch and dinner; breakfast keeps its own 3 days)`);
  // meal slots: no lunch planned
  w = mk({ slots: { Lunch: false } }, i);
  ok(w.every((d) => d.meals.find((m) => m.slot === "Lunch")?.notPlanned) && w.every((d) => !d.meals.find((m) => m.slot === "Dinner")?.eatOut), `week ${i}: lunch should be left open every day and dinner planned`);
  // once in a while: only when due, then exactly one
  const rare = ["gnocchi", "gochujang"];
  const not = generateWeek(tg, 65, 30, { blocked, days, settings: { ...normaliseSettings({}, 65), rareDue: false } });
  ok(rareUsedIn(not, rare).length === 0, `week ${i}: a rare meal was planned when none was due`);
  const due = generateWeek(tg, 65, 30, { blocked, days, settings: { ...normaliseSettings({}, 65), rareDue: true } });
  const rareMeals = due.flatMap((d) => d.meals).filter((m) => (m.items || []).some(([x]) => rare.includes(x)));
  ok(rareMeals.length === 1, `week ${i}: ${rareMeals.length} rare meals planned when one was due`);
}

// when it is due
const S = normaliseSettings({}, 65);
ok(rareDue(S, {}, "2027-01-05") === true, "nothing planned yet means due");
ok(rareDue(S, { gnocchi: "2027-01-05" }, "2027-01-12") === false, "a week after is not due");
ok(rareDue(S, { gnocchi: "2027-01-05" }, "2027-01-19") === false, "two weeks after is not due");
ok(rareDue(S, { gnocchi: "2027-01-05" }, "2027-01-26") === true, "three weeks after is due");
ok(rareDue(S, { gochujang: "2027-01-05" }, "2027-01-12") === false, "either ingredient counts");

// home meals a week, delivery day
const V = [{ id: "bc", name: "Butter chicken", kind: "main", kcal: 380, protein: 20, carbs: 30, fat: 18 }];
const home = { varieties: V, counts: { bc: 20 }, perWeek: 3 };
ok(planHomeMeals(withHomePerWeek(home, normaliseSettings({ homePerWeek: 5 }, 65)), days).length === 5, "5 home meals when asked");
ok(planHomeMeals(withHomePerWeek(home, normaliseSettings({ homePerWeek: 1 }, 65)), days).length === 1, "1 home meal when asked");
ok(planHomeMeals(withHomePerWeek(home, normaliseSettings({}, 65)), days).length === 3, "auto keeps the freezer's own number");
ok(nextWeekday("Tue", "2027-01-05") === "2027-01-05" && nextWeekday("Tue", "2027-01-06") === "2027-01-12" && nextWeekday("Sun", "2027-01-05") === "2027-01-10", "next delivery day");
ok(normaliseSettings({ deliveryDay: "Funday" }, 65).deliveryDay === SETTINGS_DEFAULTS.deliveryDay, "bad delivery day falls back");
ok(normaliseSettings({}, 80).budget === 80 && normaliseSettings({}, 0).budget === 65, "budget comes from the profile");
ok(templates.dinner.some((t) => t.items.some(([x]) => x === "gnocchi")) && templates.dinner.some((t) => t.items.some(([x]) => x === "gochujang")), "the once-in-a-while meals exist");

console.log(fails ? `settings: ${fails} FAILURES` : "settings: every setting changes the plan");
process.exit(fails ? 1 : 0);
