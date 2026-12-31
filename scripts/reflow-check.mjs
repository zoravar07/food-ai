// Re-flow: moving or swapping one meal changes that meal and, at most, the one it swaps with. If food would go
// past its date anywhere else, nothing else moves: a "reflow" heads-up lists the exact changes, and the owner
// accepts (those moves are applied) or undoes (the app puts the plan back). Never a silent reshuffle.
import { calculateTargets } from "../src/lib/macroEngine.js";
import { excludeDisliked } from "../src/lib/mealPlanner.js";
import { generateFirstShop } from "../src/lib/firstShop.js";
import { buildGroceryList } from "../src/lib/groceryListGenerator.js";
import { daysFrom } from "../src/lib/weeks.js";
import { moveMeal, replaceWith, chooseOption, lateMeals, candidates, reflow as reflowAll } from "../src/lib/weekOps.js";
import { isLive } from "../src/lib/quantities.js";

const N = Number(process.env.N || 12), MOVES = Number(process.env.MOVES || 40);
const tg = calculateTargets({ age: 19, height_cm: 185, weight_kg: 72.5, sex: "male", training_days: 5, goal: "recomp" });
const blocked = excludeDisliked(["corn", "peas"]);
let fails = 0, moves = 0, heads = 0, accepted = 0;
const ok = (c, m) => { if (!c) { fails++; if (fails < 25) console.log("  FAIL: " + m); } };
let seed = 7; const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const MAIN = ["Breakfast", "Lunch", "Dinner"];
const ids = (s) => s.plan.map((d) => d.meals.map((m) => `${m.slot}:${m.id}`));
const diff = (a, b) => { const out = []; ids(a).forEach((row, di) => row.forEach((v, k) => { if (v !== ids(b)[di][k]) out.push(`${di}|${v.split(":")[0]}`); })); return out; };

for (let n = 0; n < N; n++) {
  const start = `2026-09-${String(6 + (n % 20)).padStart(2, "0")}`;
  const plan = generateFirstShop(tg, 65, 12, { blocked, days: daysFrom(start) });
  const list = buildGroceryList(plan, {});
  const kitchen = {};
  for (const it of list.items) if (it.buyGrams > 0) kitchen[it.id] = { qty: it.buyGrams, full: it.buyGrams, boughtOn: start };
  let state = { start, today: 0, plan, kitchen, home: { varieties: [], counts: {} }, targets: tg, blocks: {} };
  state = { ...state, plan: reflowAll(state).state.plan };   // delivery day: the plan starts settled, as the flex check does
  const live = state.plan.flatMap((d, di) => d.meals.filter((m) => MAIN.includes(m.slot) && isLive(m)).map((m) => ({ di, slot: m.slot })));
  for (let k = 0; k < MOVES; k++) {
    const a = live[Math.floor(rand() * live.length)], b = live[Math.floor(rand() * live.length)];
    if (a.di === b.di && a.slot === b.slot) continue;
    const before = JSON.stringify(state);
    const r = moveMeal(state, a, b);
    moves++;
    ok(JSON.stringify(state) === before, "moveMeal touched the state it was given");
    const changed = diff(state, r.state), allowed = [`${a.di}|${a.slot}`, `${b.di}|${b.slot}`];
    ok(changed.every((c) => allowed.includes(c)), `move ${a.di}${a.slot} to ${b.di}${b.slot} also changed ${changed.filter((c) => !allowed.includes(c)).join(", ")}`);
    ok(!/I also moved/.test(r.note || ""), `silent reshuffle in the note: ${r.note}`);
    const warn = (r.warnings || []).find((w) => w.type === "reflow");
    if (warn) {
      heads++;
      ok(Array.isArray(warn.changes) && warn.changes.length > 0, "reflow warning without the exact changes");
      ok(warn.options.some((o) => o.kind === "accept") && warn.options.some((o) => o.kind === "undo"), "reflow warning must offer accept and undo");
      const acc = chooseOption(r.state, warn, "accept");
      accepted++;
      ok(JSON.stringify(ids(acc.state)) === JSON.stringify(ids(warn.proposed)), "accepting did not apply exactly what was shown");
      ok(diff(r.state, acc.state).length >= 2, "accepting changed fewer meals than the card listed");
    }
    // replace-with: the same promise
    const t = candidates(state, a).covered[0];
    if (t && t.id !== undefined) {
      const rr = replaceWith(state, a, t.id);
      const ch = diff(state, rr.state);
      ok(ch.every((c) => c === `${a.di}|${a.slot}` || (rr.warnings || []).some((w) => w.type === "reflow" || w.type === "swapped")), `replace changed ${ch.join(", ")} with no heads-up`);
    }
  }
}
console.log(`reflow: ${moves} moves, ${heads} heads-up cards, ${accepted} accepted | silent reshuffles: ${fails ? "see failures" : "none"}`);
console.log(fails ? `reflow: ${fails} FAILURES` : "reflow: every move changed only its own meals, the rest came as a heads-up");
process.exit(fails ? 1 : 0);
