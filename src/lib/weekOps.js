// weekOps.js — the flexible week.
//
// A week is a set of meals backed by what was bought. The days are only a suggested order. Every action
// here takes a state and returns a NEW state, so undo is putting the old one back, exactly.
//
//   state = {
//     start      date of plan day 0 (YYYY-MM-DD)
//     today      index of today in the plan (0-6, 7+ = past the end)
//     plan       [{ day, meals: [{ slot, id, name, items, kcal, protein, ... }], totals }]
//     kitchen    { ingredientId: { qty, boughtOn, frozenOn? } }   what is in the kitchen
//     home       { varieties, counts }                            freezer packets (home meals)
//     targets    macro targets, used to rescale a day after a swap
//     blocks     { "di|Slot": "out" | "event" | "late" }          plan-ahead marks
//   }
//
// What an action returns: { state, warnings, note }. Warnings never refuse the action. Each one names what
// would go off or run short and carries the closest options that work (move it earlier, freeze it, swap).
//
// Eating a meal is the only thing that takes food out of the kitchen. Planned meals only RESERVE it, so
// "eaten out", "skipped" and "home packet" put the ingredients back by simply no longer reserving them.

import { templates, setMealOnDay, EAT_OUT, SIMPLE_MEALS } from "./mealPlanner.js";
import { allIngredients } from "./foodDatabase.js";
import { analyseDay } from "./macroEngine.js";
import { packetMacros, homeLabel } from "./homeStock.js";
import {
  itemsOf, isLive, freeMap, reservedMap, useByOf, freezable, daysBetween, addDays, PORTIONS,
} from "./quantities.js";

const MAIN = ["Breakfast", "Lunch", "Dinner"];
const order = (di, slot) => di * 3 + MAIN.indexOf(slot);
const clone = (x) => JSON.parse(JSON.stringify(x));
const key = (di, slot) => `${di}|${slot}`;
const slotKey = (slot) => slot.toLowerCase();

export const mealAt = (state, di, slot) => state.plan[di]?.meals.find((m) => m.slot === slot);
const dayName = (state, di) => state.plan[di]?.day || `day ${di + 1}`;
const label = (state, di, slot) => `${dayName(state, di)} ${slot.toLowerCase()}`;

/** The real template behind a planned meal, or null for open slots (eating out, home, skipped). */
function tplOf(meal) {
  if (!meal || meal.eatOut || meal.dropped) return null;
  for (const list of Object.values(templates)) { const t = list.find((x) => x.id === meal.id); if (t) return t; }
  return null;
}
const allTemplates = () => [...templates.breakfast, ...templates.lunch, ...templates.dinner];

function withTotals(day) {
  return { ...day, totals: day.meals.reduce((a, m) => ({ kcal: Math.round(a.kcal + (m.kcal || 0)), protein: Math.round(a.protein + (m.protein || 0)) }), { kcal: 0, protein: 0 }) };
}
function putMeal(state, di, slot, tpl) {
  const plan = state.plan.slice();
  plan[di] = withTotals(setMealOnDay(plan[di], slot, tpl, state.targets));
  return { ...state, plan };
}
/** Put a ready-made meal object (a home packet, an eating-out marker) on a slot, scaling the rest of the day. */
function putPseudo(state, di, slot, meal) { return putMeal(state, di, slot, meal); }

// ------------------------------------------------------------------ the shape of "what can I use"

/** Free food: the kitchen minus what planned meals hold. `except` leaves one meal out (the one being replaced). */
export const freeFor = (state, except = null) => freeMap(state.kitchen, state.plan, state.today, except);

function needs(items) { const n = {}; for (const [id, q] of items) n[id] = (n[id] || 0) + q; return n; }

/** Whose reservation would a choice dip into? Walks the later planned meals that hold the short ingredient. */
function holders(state, id, except) {
  const out = [];
  state.plan.forEach((d, di) => {
    if (di < state.today) return;
    d.meals.forEach((m) => {
      if (except && except.di === di && except.slot === m.slot) return;
      if (!isLive(m)) return;
      if (itemsOf(m).some(([x]) => x === id)) out.push({ di, slot: m.slot, name: m.name });
    });
  });
  return out;
}

/** Every meal he could make in this slot from what is in the kitchen. `covered` fits the free amount; `borrow`
 *  is made from food another planned meal holds (the response says which meal, so it can be swapped for). */
export function candidates(state, at) {
  const cur = mealAt(state, at.di, at.slot);
  const free = freeFor(state, at);              // the meal being replaced gives its own food back
  const covered = [], borrow = [];
  for (const tpl of [...templates[slotKey(at.slot)] || [], ...simpleMeals(state, at)]) {
    if (cur && tpl.id === cur.id) continue;
    const built = putMeal(state, at.di, at.slot, tpl);
    const m = mealAt(built, at.di, at.slot);
    const short = [];
    for (const [id, q] of itemsOf(m)) {
      const have = Number(state.kitchen[id]?.qty) || 0;
      if (have < q) { short.push({ id, miss: true }); continue; }
      if ((free[id] ?? 0) < q) short.push({ id, from: holders(state, id, at) });
    }
    if (short.some((s) => s.miss)) continue;               // not in the kitchen at all: not offered
    if (!short.length) covered.push(tpl);
    else borrow.push({ tpl, takes: short });
  }
  return { covered, borrow };
}

// ------------------------------------------------------------------ simple meals

/** Quick meals made from what is lying around. Each needs only what the kitchen can spare. */
export const SIMPLE = SIMPLE_MEALS;
const withMacros = (t) => ({ proteinAnchor: null, carbAnchor: null, ...t, ...analyseDay([t], allIngredients) });
function simpleMeals() { return SIMPLE.map(withMacros); }

// ------------------------------------------------------------------ re-flow (use-by)

/** The last plan day an ingredient is good for, from the kitchen row (or, for food not bought yet, the start). */
function lastDayFor(state, id) {
  const row = state.kitchen[id] || { boughtOn: state.start };
  const by = useByOf(id, row);
  return by == null ? Infinity : daysBetween(state.start, by);
}
const deadlineOf = (state, meal) => itemsOf(meal).reduce((d, [id]) => Math.min(d, lastDayFor(state, id)), Infinity);
const worstItem = (state, meal) => itemsOf(meal).reduce((w, [id]) => (lastDayFor(state, id) < (w ? lastDayFor(state, w) : Infinity) ? id : w), null);

/** Planned meals that can still move: live, not before today. */
function movable(state) {
  const out = [];
  state.plan.forEach((d, di) => {
    if (di < state.today) return;
    d.meals.forEach((m) => { if (MAIN.includes(m.slot) && isLive(m) && !state.blocks?.[key(di, m.slot)]) out.push({ di, slot: m.slot, meal: m }); });
  });
  return out;
}
const classOf = (slot) => (slot === "Breakfast" ? "b" : "m");

function swapPositions(state, a, b) {
  const ta = tplOf(a.meal), tb = tplOf(b.meal);
  let s = state;
  if (ta && tb) {
    s = putMeal(s, a.di, a.slot, tb);
    s = putMeal(s, b.di, b.slot, ta);
    return s;
  }
  const plan = s.plan.map((d) => ({ ...d, meals: d.meals.slice() }));
  const ia = plan[a.di].meals.findIndex((m) => m.slot === a.slot), ib = plan[b.di].meals.findIndex((m) => m.slot === b.slot);
  const ma = plan[a.di].meals[ia], mb = plan[b.di].meals[ib];
  plan[a.di].meals[ia] = { ...mb, slot: a.slot }; plan[b.di].meals[ib] = { ...ma, slot: b.slot };
  plan[a.di] = withTotals(plan[a.di]); plan[b.di] = withTotals(plan[b.di]);
  return { ...s, plan };
}

/** Does a meal sitting `di` days in with this template repeat what is next to it? */
function repeatsAt(state, di, slot, id) {
  for (let k = Math.max(0, di - 2); k <= Math.min(state.plan.length - 1, di + 2); k++) {
    if (k === di) continue;
    if (state.plan[k].meals.some((m) => m.id === id && isLive(m))) return true;
  }
  return false;
}

/** Past-use-by problems in the current plan: [{ di, slot, id, late }]. */
export function lateMeals(state) {
  const out = [];
  for (const p of movable(state)) {
    const dl = deadlineOf(state, p.meal);
    if (p.di > dl) { const id = worstItem(state, p.meal); out.push({ di: p.di, slot: p.slot, id, name: p.meal.name, late: p.di - dl, deadline: dl }); }
  }
  return out;
}

/** Move meals so every perishable is eaten by its use-by date. Minimal moves: a late meal swaps with the
 *  latest earlier meal whose own deadline can take its place. Whatever cannot be fixed comes back as a
 *  warning with the closest options. */
export function reflow(state) {
  let s = state;
  const moved = [];
  for (let guard = 0; guard < 40; guard++) {
    const late = lateMeals(s).sort((x, y) => y.late - x.late)[0];
    if (!late) break;
    const mv = movable(s), me = mv.find((p) => p.di === late.di && p.slot === late.slot);
    const dl = deadlineOf(s, me.meal);
    const pool = mv.filter((p) => classOf(p.slot) === classOf(me.slot) && p !== me && p.di <= dl && p.di >= s.today && order(p.di, p.slot) < order(me.di, me.slot));
    const ok = pool.filter((p) => deadlineOf(s, p.meal) >= me.di).sort((x, y) => order(y.di, y.slot) - order(x.di, x.slot));
    const clean = ok.find((p) => !repeatsAt(s, p.di, p.slot, me.meal.id)) || ok[0];
    if (!clean) break;
    s = swapPositions(s, me, clean);
    moved.push(`${me.meal.name} to ${label(s, clean.di, clean.slot)}`);
  }
  const warnings = lateMeals(s).map((l) => lateWarning(s, l));
  return { state: s, warnings, moved };
}

function lateWarning(state, l) {
  const name = allIngredients.find((x) => x.id === l.id)?.name || l.id;
  const mv = movable(state).filter((p) => classOf(p.slot) === classOf(l.slot) && p.di >= state.today && order(p.di, p.slot) < order(l.di, l.slot));
  const target = mv.filter((p) => p.di <= l.deadline).sort((a, b) => order(b.di, b.slot) - order(a.di, a.slot))[0]
    || mv.sort((a, b) => order(a.di, a.slot) - order(b.di, b.slot))[0];
  const options = [];
  if (target) {
    const still = Math.max(0, target.di - l.deadline);
    options.push({ kind: "earlier", to: { di: target.di, slot: target.slot }, still,
      text: still ? `Move it to ${label(state, target.di, target.slot)}, the earliest slot that works. It is still ${still} day${still === 1 ? "" : "s"} late.` : `Move it to ${label(state, target.di, target.slot)}.` });
  }
  if (freezable(l.id)) options.push({ kind: "freeze", id: l.id, text: `Freeze the ${name.toLowerCase()} today. It keeps ${28} days.` });
  options.push({ kind: "simple", text: "Eat it in a simpler meal today." });
  const until = l.deadline < state.today ? "already past its date" : `only good until ${dayName(state, Math.min(6, l.deadline))}`;
  const text = `${name} is ${until}. ${label(state, l.di, l.slot)} (${l.name}) is ${l.late} day${l.late === 1 ? "" : "s"} after that.`;
  return { type: "late", at: { di: l.di, slot: l.slot }, id: l.id, name, late: l.late, text, options };
}

/** Take one of the options a warning offered. Always works: it does the closest thing that can be done. */
export function chooseOption(state, warning, kind) {
  const opt = warning.options.find((o) => o.kind === kind);
  if (!opt) return { state, warnings: [warning], note: "That option is not available." };
  if (kind === "accept" && warning.type === "reflow") return { state: warning.proposed, warnings: warning.remaining || [], note: `Moved to keep food in date: ${warning.changes.join(", ")}.` };
  if (kind === "freeze") {
    const row = state.kitchen[opt.id];
    const kitchen = { ...state.kitchen, [opt.id]: { ...row, frozenOn: addDays(state.start, state.today) } };
    return settle({ ...state, kitchen }, `Frozen. It keeps until ${useByOf(opt.id, kitchen[opt.id])}.`);
  }
  if (kind === "earlier") {
    const from = mealAt(state, warning.at.di, warning.at.slot), to = mealAt(state, opt.to.di, opt.to.slot);
    const s = swapPositions(state, { ...warning.at, meal: from }, { ...opt.to, meal: to });
    return settle(s, `${from.name} moved to ${label(s, opt.to.di, opt.to.slot)}.`);
  }
  return simpleInstead(state, warning.at);
}

// ------------------------------------------------------------------ the actions

/** The change itself is all that happens. If keeping food in date would need other meals to move, they do not
 *  move: they come back as a "reflow" heads-up listing the exact changes, which the owner accepts or undoes. */
function settle(state, note, more = []) {
  const r = reflow(state);
  if (!r.moved.length) return { state, warnings: [...more, ...r.warnings], note, moved: [] };
  const warn = {
    type: "reflow",
    text: "To keep your food in date, these meals would also move:",
    changes: r.moved,
    proposed: r.state,
    remaining: r.warnings,
    options: [{ kind: "accept", text: "Apply these moves" }, { kind: "undo", text: "Undo my change" }],
  };
  return { state, warnings: [...more, warn], note, moved: [] };
}
const wrap = (state, note) => settle(state, note);

/** Move a meal to another slot or day. Whatever is in the target slot swaps into its place. */
export function moveMeal(state, from, to) {
  const a = mealAt(state, from.di, from.slot), b = mealAt(state, to.di, to.slot);
  if (!a || !b || (from.di === to.di && from.slot === to.slot)) return { state, warnings: [], note: "Nothing to move." };
  if (to.di < state.today || from.di < state.today) return { state, warnings: [], note: "That day has passed." };
  const s = swapPositions(state, { ...from, meal: a }, { ...to, meal: b });
  return wrap(s, `${a.name} moved to ${label(s, to.di, to.slot)}${b.eatOut || !isLive(b) ? "" : `, ${b.name} to ${label(s, from.di, from.slot)}`}.`);
}
export const swapMeals = moveMeal;

function keepWas(meal) { return meal.was || { id: meal.id, name: meal.name, items: meal.items, kcal: meal.kcal, protein: meal.protein }; }

/** Eaten out: its food goes back to the kitchen (it stops being reserved). */
export function eatOut(state, at) {
  const m = mealAt(state, at.di, at.slot); if (!m) return { state, warnings: [], note: "No meal there." };
  const s = putPseudo(state, at.di, at.slot, { ...EAT_OUT, was: keepWas(m) });
  return wrap(s, `${label(s, at.di, at.slot)} eaten out. Its food stays in the kitchen.`);
}

/** Not hungry: skipped. Same effect on the kitchen as eating out. */
export function skip(state, at) {
  const m = mealAt(state, at.di, at.slot); if (!m) return { state, warnings: [], note: "No meal there." };
  const s = putPseudo(state, at.di, at.slot, { ...EAT_OUT, id: "skipped", name: "Skipped", skipped: true, was: keepWas(m) });
  return wrap(s, `${label(s, at.di, at.slot)} skipped. Its food stays in the kitchen.`);
}

/** Packets in the freezer not yet planned on a meal. */
export function packetsFree(state) {
  const left = { ...(state.home?.counts || {}) };
  state.plan.forEach((d) => d.meals.forEach((m) => { if (m.home && !m.st) (m.packets || []).forEach((p) => { left[p.varietyId] = (left[p.varietyId] || 0) - p.n; }); }));
  return left;
}

/** A home packet instead: takes one from the freezer, the planned food goes back. With an empty freezer it
 *  offers a simple meal instead of refusing. */
export function homePacket(state, at) {
  const m = mealAt(state, at.di, at.slot); if (!m) return { state, warnings: [], note: "No meal there." };
  const left = packetsFree(state), vs = (state.home?.varieties || []).filter((v) => !v.archived && v.kind === "main" && (left[v.id] || 0) > 0);
  if (!vs.length) {
    return { state, note: "No home packets left in the freezer.", warnings: [{ type: "noPackets", at, text: "There are no home packets left to take.", options: [{ kind: "simple", text: "Make something simple from the kitchen instead." }] }] };
  }
  const v = vs[0], packets = [{ varietyId: v.id, name: v.name, n: 1 }];
  const carb = (state.home.varieties || []).find((x) => !x.archived && x.kind === "carb" && (left[x.id] || 0) > 0);
  if (carb && at.slot === "Dinner") packets.push({ varietyId: carb.id, name: carb.name, n: 1 });
  const mac = packetMacros(packets, state.home.varieties);
  const home = { id: `home_${v.id}`, name: homeLabel(packets, state.home.varieties), items: [], eatOut: true, home: true, packets, kcal: Math.round(mac.kcal), protein: Math.round(mac.protein), time: 3, proteinAnchor: null, carbAnchor: null, was: keepWas(m) };
  const s = putPseudo(state, at.di, at.slot, home);
  return wrap(s, `${label(s, at.di, at.slot)}: ${home.name}. Its planned food stays in the kitchen.`);
}

/** Something simple from what is in the kitchen. Picks the first one the free amount covers (or says there is none). */
export function simpleInstead(state, at, id = null) {
  const m = mealAt(state, at.di, at.slot); if (!m) return { state, warnings: [], note: "No meal there." };
  const free = freeFor(state, at);
  const fits = simpleMeals().filter((t) => !id || t.id === id).filter((t) => itemsOf(t).every(([i, q]) => (free[i] ?? 0) >= q));
  const near = simpleMeals().filter((t) => !id || t.id === id).filter((t) => itemsOf(t).every(([i, q]) => (Number(state.kitchen[i]?.qty) || 0) >= q));
  const pick = fits[0] || near[0];
  if (!pick) return { state, note: "Nothing simple can be made from what is in the kitchen.", warnings: [{ type: "nothingSimple", at, text: "The kitchen cannot make any of the simple meals right now.", options: [{ kind: "out", text: "Mark it as eaten out." }] }] };
  const s = putMeal(state, at.di, at.slot, { ...pick, was: undefined });
  const placed = mealAt(s, at.di, at.slot); placed.was = keepWas(m);
  const r = wrap(s, `${label(s, at.di, at.slot)}: ${pick.name}.`);
  if (!fits[0]) r.warnings.push({ type: "borrow", at, text: `${pick.name} uses food that other planned meals hold.`, options: [] });
  return r;
}

/** Replace with any meal the kitchen can make. If it uses another planned meal's food, say whose, and offer to
 *  swap that meal for something the kitchen can still cover. */
export function replaceWith(state, at, tplId, { fixDisplaced = true } = {}) {
  const m = mealAt(state, at.di, at.slot); if (!m) return { state, warnings: [], note: "No meal there." };
  const tpl = [...allTemplates(), ...simpleMeals()].find((t) => t.id === tplId); if (!tpl) return { state, warnings: [], note: "No such meal." };
  const { covered, borrow } = candidates(state, at);
  const b = borrow.find((x) => x.tpl.id === tplId);
  if (!b && !covered.some((t) => t.id === tplId)) return { state, warnings: [{ type: "notMakeable", at, text: `${tpl.name} cannot be made from the kitchen.`, options: [] }], note: "Not in the kitchen." };
  let s = putMeal(state, at.di, at.slot, tpl);
  mealAt(s, at.di, at.slot).was = keepWas(m);
  const warnings = [];
  if (b) {
    const names = [...new Set(b.takes.flatMap((t) => t.from.map((f) => `${label(s, f.di, f.slot)} (${f.name})`)))];
    warnings.push({ type: "borrow", at, text: `${tpl.name} uses food held for ${names.join(" and ")}.`, displaced: b.takes.flatMap((t) => t.from) });
    if (fixDisplaced) {
      for (const d of [...new Map(b.takes.flatMap((t) => t.from).map((f) => [key(f.di, f.slot), f])).values()]) {
        const cur = mealAt(s, d.di, d.slot);
        if (!cur || !isLive(cur)) continue;
        const fr = freeFor(s);
        const stillShort = itemsOf(cur).some(([i, q]) => (fr[i] ?? 0) < 0 && (fr[i] ?? 0) + q < q);
        if (!stillShort) continue;
        const alt = candidates(s, d).covered[0] || simpleMeals().find((t) => itemsOf(t).every(([i, q]) => (freeFor(s, d)[i] ?? 0) >= q));
        if (alt) { const was = cur; s = putMeal(s, d.di, d.slot, alt); mealAt(s, d.di, d.slot).was = keepWas(was); warnings.push({ type: "swapped", text: `${label(s, d.di, d.slot)} swapped to ${alt.name} so it is still covered.` }); }
      }
    }
  }
  return settle(s, `${label(s, at.di, at.slot)}: ${tpl.name}.`, warnings);
}

/** Put an eaten-out, skipped or home-packet slot back on the plan as the meal it was. */
export function putBack(state, at) {
  const m = mealAt(state, at.di, at.slot), was = m?.was;
  const tpl = was && [...allTemplates(), ...simpleMeals()].find((t) => t.id === was.id);
  if (!tpl) return { state, warnings: [], note: "Nothing to put back." };
  const s = putMeal(state, at.di, at.slot, tpl);
  return wrap(s, `${label(s, at.di, at.slot)} back on the plan: ${tpl.name}.`);
}

/** Plan ahead: mark a slot as dinner out, an event, or late. Out and event leave the slot open; late puts a home
 *  packet there, or something simple when the freezer is empty. */
export function setBlock(state, at, kind) {
  const blocks = { ...(state.blocks || {}), [key(at.di, at.slot)]: kind };
  let s = { ...state, blocks };
  const m = mealAt(s, at.di, at.slot);
  if (!m || !isLive(m)) return { state: s, warnings: [], note: `${label(s, at.di, at.slot)} marked ${kind}.` };
  if (kind === "late") {
    const r = homePacket({ ...s, blocks: { ...blocks } }, at);
    if (r.state !== s && mealAt(r.state, at.di, at.slot)?.home) return { ...r, state: { ...r.state, blocks }, note: `${label(r.state, at.di, at.slot)} is a late one: a home packet.` };
    const q = simpleInstead({ ...s, blocks: { ...blocks } }, at);
    return { ...q, state: { ...q.state, blocks }, note: `${label(q.state, at.di, at.slot)} is a late one: something simple.` };
  }
  const r = eatOut(s, at);
  return { ...r, state: { ...r.state, blocks }, note: `${label(r.state, at.di, at.slot)} marked ${kind}. Nothing is planned for it.` };
}
export function clearBlock(state, at) {
  const blocks = { ...(state.blocks || {}) }; delete blocks[key(at.di, at.slot)];
  return { state: { ...state, blocks }, warnings: [], note: "Mark removed." };
}

/** Hook for Google Calendar later. Returns [{ di, slot, kind }] to feed setBlock. Not built yet. */
export async function blocksFromCalendar(/* { start, end } */) { return []; }

// ------------------------------------------------------------------ eating and snacking

/** Eat a planned meal: its food leaves the kitchen. Scooped items scale with the portion; nothing goes below zero. */
export function eat(state, at, size = "normal") {
  const m = mealAt(state, at.di, at.slot); if (!m || !isLive(m)) return { state, warnings: [], note: "Nothing to eat there." };
  const f = PORTIONS[size] ?? 1, kitchen = { ...state.kitchen }, expired = [];
  const date = addDays(state.start, at.di);
  for (const [id, q] of itemsOf(m, f)) {
    const row = kitchen[id]; if (!row) continue;
    const by = useByOf(id, row);
    if (by && by < date) expired.push(id);
    kitchen[id] = { ...row, qty: Math.max(0, Math.round((Number(row.qty) - q) * 10) / 10) };
  }
  const plan = state.plan.map((d, i) => (i !== at.di ? d : { ...d, meals: d.meals.map((x) => (x.slot === at.slot ? { ...x, st: "eaten", portion: size } : x)) }));
  const s = { ...state, plan, kitchen };
  const r = shortWarnings(s);
  if (expired.length) r.warnings.unshift({ type: "expired", text: `${expired.join(", ")} was past its date.`, options: [] });
  return { ...r, note: `${label(s, at.di, at.slot)} eaten (${size}).` };
}

/** A snack taken from the kitchen. It may eat into food reserved for a planned meal: the response says which. */
export function snack(state, id, qty) {
  const row = state.kitchen[id]; if (!row) return { state, warnings: [], note: "Not in the kitchen." };
  const kitchen = { ...state.kitchen, [id]: { ...row, qty: Math.max(0, Math.round((Number(row.qty) - qty) * 10) / 10) } };
  const s = { ...state, kitchen };
  return { ...shortWarnings(s), note: `Snack taken.` };
}

/** Planned meals the kitchen can no longer cover (after a snack, a big portion, or food going off). The latest meals
 *  are the ones to give up. Each warning offers a covered replacement. */
export function shortWarnings(state) {
  const warnings = [];
  const res = reservedMap(state.plan, state.today), short = {};
  for (const [id, q] of Object.entries(res)) { const have = Number(state.kitchen[id]?.qty) || 0; if (have < q - 1e-6) short[id] = q - have; }
  if (!Object.keys(short).length) return { state, warnings };
  const meals = movable(state).sort((a, b) => order(b.di, b.slot) - order(a.di, a.slot));
  for (const p of meals) {
    const its = itemsOf(p.meal).filter(([id]) => short[id] > 1e-6);
    if (!its.length) continue;
    for (const [id, q] of its) short[id] -= q;
    const alt = candidates(state, p).covered[0] || simpleMeals().find((t) => itemsOf(t).every(([i, qq]) => (freeFor(state, p)[i] ?? 0) >= qq));
    warnings.push({ type: "short", at: { di: p.di, slot: p.slot }, id: its[0][0], name: allIngredients.find((x) => x.id === its[0][0])?.name, text: `Not enough ${(allIngredients.find((x) => x.id === its[0][0])?.name || its[0][0]).toLowerCase()} left for ${label(state, p.di, p.slot)} (${p.meal.name}).`, options: alt ? [{ kind: "replace", id: alt.id, text: `Swap it for ${alt.name}, which the kitchen covers.` }] : [{ kind: "out", text: "Mark it as eaten out." }] });
  }
  return { state, warnings };
}

/** Apply the swap a "short" warning offered. */
export function fixShort(state, warning) {
  const o = warning.options[0];
  if (!o) return { state, warnings: [], note: "" };
  if (o.kind === "replace") return replaceWith(state, warning.at, o.id);
  return eatOut(state, warning.at);
}

/** Food that has gone past its date leaves the kitchen (the day after). Returns what was thrown out. */
export function sweepExpired(state, date) {
  const kitchen = { ...state.kitchen }, gone = [];
  for (const [id, row] of Object.entries(kitchen)) {
    const by = useByOf(id, row);
    if (by && by < date && Number(row.qty) > 0) { gone.push(id); kitchen[id] = { ...row, qty: 0 }; }
  }
  return { state: { ...state, kitchen }, gone };
}

export { clone };
