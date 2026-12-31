// Goals and manual targets. Runs as part of `npm run check`.
import { calculateTargets, withOverrides, targetsFor, GOALS } from "../src/lib/macroEngine.js";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("  FAIL: " + m); } };
const base = { age: 19, height_cm: 185, weight_kg: 72.5, sex: "male", training_days: 5 };
const kcal = (goal) => calculateTargets({ ...base, goal }).targetKcal;

ok(kcal("recomp") === 2554, `recomp must stay 2,554, got ${kcal("recomp")}`);
ok(calculateTargets({ ...base, goal: "recomp" }).protein === 170, "recomp protein stays 170g");
const order = ["cut", "mild_cut", "recomp", "maintain", "lean_bulk", "bulk"].map(kcal);
ok(order.every((v, i) => i === 0 || v > order[i - 1]), `goals must rise from cut to bulk, got ${order}`);
ok(kcal("bulk") > kcal("maintain") && kcal("lean_bulk") > kcal("maintain"), "bulks are surpluses");
ok(["bulk", "lean_bulk", "cut"].every((g) => calculateTargets({ ...base, goal: g }).protein === 170), "protein stays 170g on every goal");
ok(GOALS.every(([id]) => Number.isFinite(kcal(id))), "every listed goal works");

const t = calculateTargets({ ...base, goal: "recomp" });
ok(withOverrides(t, {}) === t, "no override changes nothing");
const o = withOverrides(t, { kcal: 2800, protein: 190 });
ok(o.targetKcal === 2800 && o.protein === 190, "pins apply");
ok(Math.abs(o.protein * 4 + o.fat * 9 + o.carbs * 4 - 2800) < 12, "macros still add up to the pinned calories");
const p = withOverrides(t, { protein: 200 });
ok(p.targetKcal === t.targetKcal && p.protein === 200, "pinning only protein leaves calories automatic");
ok(targetsFor({ ...base, goal: "cut" }, { kcal: "" }).targetKcal === kcal("cut"), "blank pin is ignored");
ok(withOverrides(t, { kcal: "abc" }).targetKcal === t.targetKcal, "junk pin is ignored");

if (fails) { console.log(`goals: ${fails} FAILED`); process.exit(1); }
console.log("goals: all checks held");
