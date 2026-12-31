// The flexible week, run for 8 weeks at a time with random actions on random meals.
//   moves, swaps, eating out, home packets, skips, simple meals, replace-with, plan-ahead marks,
//   small/big portions, snacks taken from reserved food, and the pre-shop check correcting drift.
// Invariants, after every action: nothing negative, nothing eaten past its use-by, undo exact (an action never
// touches the state it was given), every week's shop within budget, unused food carries over and shrinks the next shop.
// Runs as part of `npm run check`. RUNS env = how many 8-week runs (default 3).
import { calculateTargets } from "../src/lib/macroEngine.js";
import { generateWeek, excludeDisliked } from "../src/lib/mealPlanner.js";
import { generateFirstShop, FIRST_SHOP_TILL_MAX } from "../src/lib/firstShop.js";
import { buildGroceryList } from "../src/lib/groceryListGenerator.js";
import { daysFrom, iso } from "../src/lib/weeks.js";
import {
  moveMeal, eatOut, skip, homePacket, simpleInstead, replaceWith, setBlock, eat, snack, fixShort, chooseOption,
  sweepExpired, shortWarnings, candidates, mealAt, freeFor, reflow, lateMeals, clone,
} from "../src/lib/weekOps.js";
import { applyShopCheck, scoopedInKitchen, levelFor, fullOf, packSizeOf, isTracked, kindOf, useByOf, addDays, PORTIONS, SCOOPED, CHECK_LEVELS, itemsOf, isLive } from "../src/lib/quantities.js";

const RUNS = Number(process.env.RUNS || 3), WEEKS = 8;
const tg = calculateTargets({ age: 19, height_cm: 185, weight_kg: 72.5, sex: "male", training_days: 5, goal: "recomp" });
const blocked = excludeDisliked(["corn", "peas"]);
const V = [
  { id: "bc", name: "Butter chicken", kind: "main", kcal: 380, protein: 20, carbs: 30, fat: 18 },
  { id: "pp", name: "Palak paneer", kind: "main", kcal: 380, protein: 20, carbs: 30, fat: 18 },
  { id: "dl", name: "Kaali daal", kind: "daal", kcal: 230, protein: 11, carbs: 30, fat: 7 },
  { id: "pr", name: "Parathas", kind: "carb", kcal: 420, protein: 9, carbs: 56, fat: 17 },
];

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; if (fails < 30) console.log("  FAIL: " + m); } };
const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const stats = { actions: {}, warnings: 0, late: 0, short: 0, freeze: 0, earlier: 0, wasted: 0, shopsFirst: [], shopsSteady: [], noLeftover: [], withLeftover: [], checkErr: [], blocks: 0, snacks: 0 };
const bump = (k) => { stats.actions[k] = (stats.actions[k] || 0) + 1; };

const MAIN = ["Breakfast", "Lunch", "Dinner"];
const liveMeals = (s) => s.plan.flatMap((d, di) => d.meals.map((m) => ({ di, slot: m.slot, m }))).filter((x) => x.di >= s.today && MAIN.includes(x.slot) && isLive(x.m));

/** Invariants that must hold after every action. */
function invariants(s, where) {
  for (const [id, row] of Object.entries(s.kitchen)) ok(Number(row.qty) >= 0, `${where}: ${id} went negative (${row.qty})`);
  ok(s.plan.length === 7, `${where}: plan lost a day`);
  s.plan.forEach((d, di) => MAIN.forEach((sl) => ok(d.meals.some((m) => m.slot === sl), `${where}: day ${di} lost its ${sl}`)));
  for (const [k, kind] of Object.entries(s.blocks || {})) {
    const [di, slot] = k.split("|"); const m = mealAt(s, +di, slot);
    if (kind !== "late") ok(!m || !isLive(m), `${where}: ${k} is marked ${kind} but a meal is planned there`);
  }
}

/** Run an action on a copy-checked state: it must not touch what it was given, and warnings are taken up. */
function act(state, name, fn, rand) {
  const before = JSON.stringify(state);
  let r;
  try { r = fn(); } catch (e) { ok(false, `${name} threw: ${e.message}`); return state; }
  ok(JSON.stringify(state) === before, `${name}: touched the state it was given (undo would not be exact)`);
  bump(name);
  let s = r.state;
  s = resolve(s, r.warnings || [], name, rand);
  invariants(s, name);
  return s;
}

/** Take up what the warnings offered: never ignore one. Returns the new state. */
function resolve(state, warnings, where, rand) {
  let s = state, queue = [...warnings], guard = 0;
  while (queue.length && guard++ < 12) {
    const w = queue.shift(); stats.warnings++;
    if (w.type === "late") {
      stats.late++;
      const kinds = w.options.map((o) => o.kind);
      const pick = rand() < 0.5 && kinds.includes("freeze") ? "freeze" : kinds.includes("earlier") ? "earlier" : kinds.includes("freeze") ? "freeze" : "simple";
      ok(w.options.length > 0, `${where}: a late warning with no option`);
      if (pick === "freeze") stats.freeze++; if (pick === "earlier") stats.earlier++;
      const before = JSON.stringify(s);
      const r = chooseOption(s, w, pick);
      ok(JSON.stringify(s) === before, `${where}: chooseOption touched its input`);
      s = r.state; queue.push(...r.warnings.filter((x) => x.type !== "late" || x.id !== w.id));
    } else if (w.type === "short") {
      stats.short++;
      const r = fixShort(s, w); s = r.state; queue.push(...(r.warnings || []).filter((x) => x.type === "short" && JSON.stringify(x.at) !== JSON.stringify(w.at)));
    } else if (w.type === "expired") ok(false, `${where}: ate something past its date: ${w.text}`);
  }
  return s;
}

function runOnce(seed) {
  const rand = rng(seed);
  let kitchen = {}, truth = {}, shopped = 0;
  const start0 = new Date(2027, 0, 12 + Math.floor(rand() * 5));
  let startDate = iso(start0);

  for (let w = 0; w < WEEKS; w++) {
    const start = startDate, days = daysFrom(start);

    // ---- before the shop: drift in the scooped estimates, then the quick check puts them right
    kitchen = { ...kitchen };
    for (const id of scoopedInKitchen(kitchen)) truth[id] = Math.min(fullOf(id, kitchen[id]), Math.max(0, (truth[id] ?? kitchen[id].qty) + (rand() - 0.5) * 0.4 * packSizeOf(id)));
    const answers = Object.fromEntries(scoopedInKitchen(kitchen).map((id) => [id, levelFor(id, truth[id], kitchen[id])]));
    const checked = applyShopCheck(kitchen, answers);
    for (const id of scoopedInKitchen(kitchen)) {
      const err = Math.abs(checked[id].qty - truth[id]) / fullOf(id, kitchen[id]);
      stats.checkErr.push(err);
      ok(err <= 0.2, `week ${w}: the check left ${id} ${Math.round(err * 100)}% of what was bought away from the truth`);
      ok(checked[id].qty === Math.round(fullOf(id, kitchen[id]) * CHECK_LEVELS[answers[id]]), `week ${w}: ${id} not set from its answer`);
    }
    kitchen = checked;
    for (const id of scoopedInKitchen(kitchen)) truth[id] = kitchen[id].qty;

    // ---- plan and shop with what is left
    const fresh = Object.entries(kitchen).filter(([id, r]) => Number(r.qty) > 0 && !(useByOf(id, r) && useByOf(id, r) < start));
    const leftovers = Object.fromEntries(fresh.map(([id, r]) => [id, Number(r.qty)]));
    const home = { varieties: V, counts: { bc: 20, pp: 20, dl: 10, pr: 12 }, perWeek: 0 };
    const first = shopped === 0;
    const plan = first ? generateFirstShop(tg, 65, 30, { blocked, days }) : generateWeek(tg, 65, 30, { blocked, days, leftovers, steady: true });
    const list = buildGroceryList(plan, leftovers), bare = buildGroceryList(plan, {});
    ok(list.estimatedTotal <= (first ? FIRST_SHOP_TILL_MAX : 65) + 1e-6, `week ${w}: shop £${list.estimatedTotal} over the limit`);
    (first ? stats.shopsFirst : stats.shopsSteady).push(list.estimatedTotal);
    if (!first) { stats.noLeftover.push(bare.estimatedTotal); stats.withLeftover.push(list.estimatedTotal); ok(list.estimatedTotal <= bare.estimatedTotal + 1e-6, `week ${w}: carry-over made the shop dearer`); }
    list.items.forEach((it) => {
      ok(!/bar\b|biscuit|cookie|protein bar/i.test(it.name || ""), `week ${w}: ${it.name} is on the list (bars and biscuits come from home)`);
      ok(it.id !== "whey", `week ${w}: whey is on the list`);
    });
    shopped++;

    // ---- delivery: stock what was bought; the week starts
    kitchen = { ...kitchen };
    for (const it of list.items) {
      if (!(it.buyGrams > 0)) continue;
      const prev = kitchen[it.id];
      kitchen[it.id] = { qty: (Number(prev?.qty) || 0) + it.buyGrams, full: (Number(prev?.qty) || 0) + it.buyGrams, boughtOn: start, ...(prev && prev.frozenOn ? { frozenOn: prev.frozenOn } : {}) };
      truth[it.id] = kitchen[it.id].qty;
    }
    // old stock keeps its own bought date unless topped up (the newer pack sets the date)
    let state = { start, today: 0, plan, kitchen, home: { varieties: V, counts: home.counts }, targets: tg, blocks: {} };
    state = { ...state, ...reflow(state) };
    invariants(state, `week ${w} start`);

    // ---- plan ahead: a few marks on future slots
    for (let k = 0; k < 2; k++) if (rand() < 0.5) {
      const di = 1 + Math.floor(rand() * 6), slot = MAIN[1 + Math.floor(rand() * 2)], kind = ["out", "event", "late"][Math.floor(rand() * 3)];
      stats.blocks++;
      state = act(state, `mark ${kind}`, () => setBlock(state, { di, slot }, kind), rand);
    }

    // ---- live the week
    for (let di = 0; di < 7; di++) {
      const date = addDays(start, di);
      state = { ...state, today: di };
      const swept = sweepExpired(state, date); stats.wasted += swept.gone.length; state = swept.state;
      state = resolve(state, shortWarnings(state).warnings, "morning", rand);
      state = resolve(state, lateMeals(state).length ? reflow(state).warnings : [], "reflow", rand);

      for (const slot of MAIN) {
        // a random action on a random planned meal from today on
        const pool = liveMeals(state);
        if (pool.length && rand() < 0.5) {
          const p = pool[Math.floor(rand() * pool.length)], at = { di: p.di, slot: p.slot };
          const roll = rand();
          if (roll < 0.14) state = act(state, "eat out", () => eatOut(state, at), rand);
          else if (roll < 0.26) state = act(state, "home packet", () => homePacket(state, at), rand);
          else if (roll < 0.36) state = act(state, "skip", () => skip(state, at), rand);
          else if (roll < 0.50) state = act(state, "simple instead", () => simpleInstead(state, at), rand);
          else if (roll < 0.66) {
            const c = candidates(state, at), all = [...c.covered, ...c.borrow.map((b) => b.tpl)];
            for (const t of c.covered.slice(0, 3)) {
              const m0 = mealAt(state, at.di, at.slot);
              // every offered "covered" meal really is covered by the free food
              const trial = replaceWith(state, at, t.id, { fixDisplaced: false }).state;
              const free = freeFor(trial);
              const own = itemsOf(mealAt(trial, at.di, at.slot));
              ok(own.every(([id]) => (free[id] ?? 0) >= -1e-6 || !isTracked(id)), `replace with ${t.name}: offered as covered but the free food does not cover it`);
              if (m0) break;
            }
            if (all.length) { const t = all[Math.floor(rand() * all.length)]; state = act(state, "replace with", () => replaceWith(state, at, t.id), rand); }
          } else {
            const other = pool[Math.floor(rand() * pool.length)];
            if (other && (other.di !== at.di || other.slot !== at.slot) && !state.blocks[`${other.di}|${other.slot}`]) state = act(state, rand() < 0.5 ? "move" : "swap", () => moveMeal(state, at, { di: other.di, slot: other.slot }), rand);
          }
        }
        // eat this slot if still live (portions vary for scooped items)
        const m = mealAt(state, di, slot);
        if (m && isLive(m)) {
          const size = ["small", "normal", "normal", "big"][Math.floor(rand() * 4)];
          const before = JSON.stringify(state.kitchen);
          const used = itemsOf(m, PORTIONS[size]);
          state = act(state, "eat", () => eat(state, { di, slot }, size), rand);
          for (const [id, q] of used) if (SCOOPED.has(id) && truth[id] != null) truth[id] = Math.max(0, truth[id] - q * (0.85 + rand() * 0.3));
          void before;
        }
        // a snack from the kitchen, often from food that is reserved for a planned meal
        if (rand() < 0.1) {
          const ids = Object.keys(state.kitchen).filter((id) => Number(state.kitchen[id].qty) > 0 && isTracked(id));
          if (ids.length) {
            const id = ids[Math.floor(rand() * ids.length)];
            const q = Math.min(state.kitchen[id].qty, kindOf(id) === "exact" ? 1 : 30 + Math.floor(rand() * 60));
            stats.snacks++;
            state = act(state, "snack", () => snack(state, id, q), rand);
          }
        }
      }
      // end of day: home packets planned for today come off the freezer count; never more than there are
      for (const m of state.plan[di].meals.filter((x) => x.home && !x.counted)) {
        const counts = { ...state.home.counts };
        for (const p of m.packets || []) { counts[p.varietyId] = (counts[p.varietyId] || 0) - p.n; ok(counts[p.varietyId] >= 0, `week ${w}: home packets ${p.name} went below zero`); }
        const plan2 = state.plan.map((d, i) => (i !== di ? d : { ...d, meals: d.meals.map((x) => (x === m ? { ...x, counted: true } : x)) }));
        state = { ...state, plan: plan2, home: { ...state.home, counts } };
      }
      // end of day: cupboard stock runs down with what was eaten (the list nets it off next shop)
      const eatenToday = state.plan[di].meals.filter((m) => m.st === "eaten");
      const kitchen2 = { ...state.kitchen };
      for (const m of eatenToday) for (const [id, q] of m.items || []) if (!isTracked(id) && kitchen2[id]) kitchen2[id] = { ...kitchen2[id], qty: Math.max(0, Math.round((kitchen2[id].qty - q) * 10) / 10) };
      state = { ...state, kitchen: kitchen2 };
    }
    // the week is over: what is left carries over
    kitchen = state.kitchen;
    startDate = addDays(start, 7);
    // the unused planned meals are simply not eaten; nothing to settle: planned meals only reserved
  }
}

for (let r = 0; r < RUNS; r++) runOnce(1000 + r * 77);

const avg = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
console.log(`flex: ${RUNS} runs of ${WEEKS} weeks | actions ${Object.entries(stats.actions).map(([k, v]) => `${k} ${v}`).join(", ")}`);
console.log(`flex: ${stats.blocks} plan-ahead marks, ${stats.snacks} snacks | ${stats.late} use-by warnings (${stats.earlier} moved earlier, ${stats.freeze} frozen), ${stats.short} shortfalls swapped | ${stats.wasted} items went off`);
console.log(`flex: first shop till avg £${avg(stats.shopsFirst).toFixed(2)} (max £${Math.max(...stats.shopsFirst).toFixed(2)}) | later shops avg £${avg(stats.shopsSteady).toFixed(2)} (max £${Math.max(...stats.shopsSteady).toFixed(2)}) | with carry-over £${avg(stats.withLeftover).toFixed(2)} vs £${avg(stats.noLeftover).toFixed(2)} without`);
console.log(`flex: pre-shop check left scooped items on average ${(avg(stats.checkErr) * 100).toFixed(0)}% of what was bought from the truth (worst ${(Math.max(...stats.checkErr, 0) * 100).toFixed(0)}%)`);
console.log(fails ? `flex: ${fails} FAILURES` : "flex: every invariant held");
process.exit(fails ? 1 : 0);
