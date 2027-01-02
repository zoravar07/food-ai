// lastsUntil.js — how long the food in Pantry lasts, and what the next shop should do about it.
//
// Pure functions: every date comes in as an argument, nothing reads a clock or the database.
//
//   foodLastsUntil   walks the meals still to eat against Pantry and says the last meal it covers. A meal that is
//                    eaten out or skipped is not cooked, so its food stays and is eaten after the plan ends: the
//                    date moves later by one meal for each.
//   suggestedDelivery the day the next shop should arrive.
//   bridgeDays       when the next delivery is later than the food, what Pantry and the freezer can make for the
//                    days in between, and which meals nothing covers.
//   carryPins        when the next delivery is earlier than the food, the meals still to eat that carry into the
//                    next plan (pinned to their dates, so they survive every budget pass).

import { templates, SIMPLE_MEALS, planHomeMeals, fixedDay } from "./mealPlanner.js";
import { itemsOf, isLive, useByOf, addDays, freezable } from "./quantities.js";
import { daysFrom, parseDay } from "./weeks.js";
import { products } from "./foodDatabase.js";

/** The last day a row can be eaten. Packs follow the planner's own rule (a listed shelf life from the delivery date;
 *  a pot or jar that only says how long it lasts once opened is sealed until then). Anything else uses its fridge days. */
function useBy(id, row) {
  const p = products[id];
  if (p && !row.frozenOn) return p.life !== undefined && row.boughtOn ? addDays(row.boughtOn, p.life) : null;
  return useByOf(id, row);
}

const MAIN = ["Breakfast", "Lunch", "Dinner"];
const SLOT_KEY = { Breakfast: "breakfast", Lunch: "lunch", Dinner: "dinner" };
/** Weighed food is bought by whole packs and planned with 3% slack, so a pantry within 10% of a meal still covers it (the whole-pack rounding and 3% planning slack add up over a week). */
const SLACK = 0.05;
/** A meal counts as covered when Pantry holds at least this share of what it needs: portions flex by a slice or a spoon. */
const NEED = 0.75;

const tplById = (id) => { for (const list of Object.values(templates)) { const t = list.find((x) => x.id === id); if (t) return t; } return null; };
/** The items of a meal that was eaten out or skipped (weekOps keeps them on `was`; the Plan button keeps the id). */
const wasItems = (m) => m?.was?.items || tplById(m?.was?.id)?.items || [];

function kitchenCopy(kitchen) {
  const k = {};
  for (const [id, r] of Object.entries(kitchen || {})) k[id] = { ...r, qty: Number(r.qty) || 0, orig: Number(r.qty) || 0 };
  return k;
}
/** What is missing for these items on `date`: the ingredient id, or null when Pantry covers them. */
function missing(k, items, date) {
  for (const [id, q] of items) {
    const row = k[id];
    if (!row || row.qty + SLACK * row.orig + 1e-6 < q * NEED) return id;
    const by = date ? useBy(id, row) : null;
    if (by && by < date && !freezable(id)) return id;   // it would be off by then (anything freezable goes in the freezer)
  }
  return null;
}
function take(k, items) { for (const [id, q] of items) if (k[id]) k[id].qty = Math.max(0, k[id].qty - q); }
const trackedOnly = (items) => itemsOf({ items });

/**
 * { plan, start, todayIdx, kitchen, freedDone } -> { date, slot, status, pushed, shortOf, live, freed }
 *   plan       7 days, meals marked `st` when eaten or dealt with (flexApp.engineState)
 *   start      ISO date of plan day 0
 *   todayIdx   index of today in the plan (0-6, 7 = the plan is over)
 *   kitchen    { id: { qty, boughtOn, frozenOn? } } from Pantry
 *   freedDone  "di|Slot" keys of meals logged as eaten out or skipped: not cooked, their food stays
 * The meals still to eat are checked against Pantry on their own days (a fresh item past its date, or too little of
 * it, ends the food). If the whole plan is covered, each meal that was not cooked adds one meal after the plan: the
 * later meals keep their order and the last one falls a slot later, so the date moves by a meal for each. That food
 * is the perishable-late, freezable kind the planner puts at the end, so only the amount left is checked.
 * date/slot: the last meal covered. status: "plan", "pushed" (stretched past the plan) or "short" (`shortOf` ran out).
 */
export function foodLastsUntil({ plan, start, todayIdx, kitchen, freedDone = new Set() }) {
  const k = kitchenCopy(kitchen);
  const from = Math.max(0, Math.min(todayIdx, plan.length));
  const planEnd = addDays(start, plan.length - 1);
  const freed = [];                                        // meals not cooked: { slot, id, items }
  const live = [];                                         // meals still to eat: { date, slot, meal }
  let last = null, shortOf = null;

  plan.forEach((d, di) => { if (di <= from) d.meals.forEach((m) => { if (m.st === "done" && freedDone.has(`${di}|${m.slot}`) && MAIN.includes(m.slot)) { const it = trackedOnly(m.items || []); if (it.length) freed.push({ slot: m.slot, id: m.id, name: m.name, items: it }); } }); });

  outer:
  for (let di = from; di < plan.length; di++) {
    const date = addDays(start, di);
    const meals = [...plan[di].meals].sort((a, b) => MAIN.indexOf(a.slot) - MAIN.indexOf(b.slot));
    for (const m of meals) {
      if (m.st || m.notPlanned || m.dropped) continue;
      if (m.eatOut && !m.home) {
        if (MAIN.includes(m.slot)) { const it = trackedOnly(wasItems(m)); if (it.length) freed.push({ slot: m.slot, id: m.was?.id, name: m.was?.name, items: it }); last = { date, slot: m.slot }; }
        continue;
      }
      if (!(isLive(m) || m.home)) continue;
      const items = itemsOf(m);
      const gone = missing(k, items, date);
      if (gone) { if (MAIN.includes(m.slot)) { shortOf = gone; break outer; } continue; }   // a snack that cannot be made never ends the food
      take(k, items);
      if (MAIN.includes(m.slot)) { last = { date, slot: m.slot }; live.push({ date, slot: m.slot, meal: m }); }
    }
  }

  const leftLive = kitchenCopy(Object.fromEntries(Object.entries(k).map(([id, r]) => [id, { ...r }])));   // Pantry after the meals still to eat, before meals not cooked are counted
  let pushed = 0;
  if (!shortOf) {
    let day = plan.length, si = 0;
    for (const f of freed) {
      if (missing(k, f.items, null)) break;               // not enough left (the date is not checked: see above)
      take(k, f.items);
      last = { date: addDays(start, day), slot: MAIN[si] };
      pushed++; si++; if (si === MAIN.length) { si = 0; day++; }
    }
  }
  const status = shortOf ? "short" : pushed ? "pushed" : "plan";
  if (!last) return { date: addDays(start, from - 1), slot: "Dinner", status, pushed: 0, shortOf, none: true, live, freed, planEnd, left: k, leftLive, freedAll: freed };
  return { date: last.date, slot: last.slot, status, pushed, shortOf, live, freed: freed.slice(0, pushed), planEnd, left: k, leftLive, freedAll: freed };
}

/** The day the next delivery should land: the morning after the last dinner the food covers, or the day itself
 *  when it only covers part of a day. Never before `today`. */
export function suggestedDelivery(lasts, today) {
  if (!lasts) return today;
  const d = lasts.slot === "Dinner" ? addDays(lasts.date, 1) : lasts.date;
  return d < today ? today : d;
}

/** "Sun 10 Jan" style, from an ISO date. */
export const niceDate = (d) => parseDay(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

const ALL_SLOT_TEMPLATES = (slot) => [...(templates[SLOT_KEY[slot]] || []).filter((t) => !t.eatOut && !t.optional), ...(slot === "Breakfast" ? [] : SIMPLE_MEALS)];

/**
 * The days between the food running out and a later delivery: what Pantry and the freezer can make.
 *   from, to   first uncovered date and the delivery date (exclusive)
 *   kitchen    Pantry as it is once the plan is eaten (the caller subtracts what the plan still needs)
 *   freezerMeals  home meals the freezer can still give (two dishes each)
 * -> { days: [{ date, meals: [{ slot, kind: "freezer"|"pantry"|null, name }] }], uncovered: [{ date, slots }] }
 */
export function bridgeDays({ from, to, kitchen, freezerMeals = 0 }) {
  const k = kitchenCopy(kitchen);
  let freezer = freezerMeals;
  const days = [], uncovered = [];
  for (let date = from; date < to; date = addDays(date, 1)) {
    const meals = [];
    for (const slot of MAIN) {
      let got = null;
      if (slot !== "Breakfast" && freezer > 0) { freezer--; got = { slot, kind: "freezer", name: "Home meal from the freezer" }; }
      if (!got) {
        const pick = ALL_SLOT_TEMPLATES(slot).find((t) => !missing(k, itemsOf(t), date));
        if (pick) { take(k, itemsOf(pick)); got = { slot, kind: "pantry", name: pick.name }; }
      }
      meals.push(got || { slot, kind: null, name: null });
    }
    days.push({ date, meals });
    const gaps = meals.filter((m) => !m.kind).map((m) => m.slot);
    if (gaps.length) uncovered.push({ date, slots: gaps });
  }
  return { days, uncovered };
}

/**
 * Meals still to eat that carry into a plan starting on `newStart` (earlier than the food runs out): the lunches and
 * dinners still planned on or after that date stay on their dates, and the meals not cooked follow on the days after
 * the old plan ends (a dinner on a dinner slot). All are pinned, so they survive every budget pass.
 * -> [{ day, slot, templateId, kind: "carry" }]
 */
export function carryPins({ plan, start, todayIdx, newStart, kitchen, freedDone = new Set(), lasts }) {
  const res = lasts?.live ? lasts : foodLastsUntil({ plan, start, todayIdx, kitchen, freedDone });
  const names = daysFrom(newStart);
  const until = addDays(newStart, 6);
  const pins = [];
  const put = (date, slot, id) => {
    if (date < newStart || date > until || slot === "Breakfast" || !id) return;      // breakfast is the same bowl most days
    if (!(templates[SLOT_KEY[slot]] || []).some((t) => t.id === id)) return;
    const day = names[Math.round((parseDay(date) - parseDay(newStart)) / 86400000)];
    if (day && !pins.some((p) => p.day === day && p.slot === slot)) pins.push({ day, slot, templateId: id, kind: "carry" });
  };
  res.live.forEach((l) => put(l.date, l.slot, l.meal.id));
  const next = { Lunch: 1, Dinner: 1 };
  res.freed.forEach((f) => { if (f.slot === "Breakfast") return; put(addDays(start, plan.length - 1 + next[f.slot]++), f.slot, f.id); });
  return pins;
}

/**
 * The gap days before a later delivery as real plan days: freezer meals first (one a day, lunch or dinner), then meals
 * made from what Pantry still holds, the meals not cooked earlier first. Nothing is scaled: a slot Pantry cannot fill
 * is left open and reported.
 *   from, to   first gap date and the delivery date (exclusive)
 *   kitchen    lasts.leftLive (Pantry once the meals still to eat are taken)
 *   freed      meals not cooked, { slot, id, items }, offered first
 *   home       { varieties, counts } the freezer as it is free for these days, or null
 * -> { plan: [{ day, meals, totals }], uncovered: [{ date, slots }], homeMeals }
 */
export function buildBridgeWeek({ from, to, kitchen, freed = [], home = null }) {
  const k = kitchenCopy(kitchen);
  const n = Math.max(0, Math.min(7, Math.round((parseDay(to) - parseDay(from)) / 86400000)));
  const names = daysFrom(from).slice(0, n);
  const homeAt = {};
  if (home?.varieties?.length && n) {
    const want = Math.min(n, 5);
    planHomeMeals({ ...home, perWeek: want, auto: false }, names).forEach((h) => { homeAt[`${h.day}|${h.slot}`] = h.meal; });
  }
  const freedLeft = freed.filter((f) => f.id).map((f) => tplById(f.id)).filter(Boolean);
  const used = new Set();
  const plan = [], uncovered = [];
  let homeMeals = 0;
  names.forEach((day, di) => {
    const date = addDays(from, di);
    const chosen = {}, gaps = [];
    for (const slot of MAIN) {
      let got = slot !== "Breakfast" ? homeAt[`${day}|${slot}`] : null;
      if (got) homeMeals++;
      if (!got) {
        const pool = [...freedLeft.filter((t) => templates[SLOT_KEY[slot]]?.some((x) => x.id === t.id)), ...ALL_SLOT_TEMPLATES(slot)]
          .filter((t, i, a) => a.findIndex((x) => x.id === t.id) === i);
        const fits = pool.filter((t) => !missing(k, itemsOf(t), date));
        got = fits.find((t) => !used.has(t.id)) || fits[0] || null;
        if (got) { take(k, itemsOf(got)); used.add(got.id); const at = freedLeft.findIndex((x) => x.id === got.id); if (at >= 0) freedLeft.splice(at, 1); }
      }
      chosen[slot] = got;
      if (!got) gaps.push(slot);
    }
    plan.push(fixedDay(day, chosen));
    if (gaps.length) uncovered.push({ date, slots: gaps });
  });
  return { plan, uncovered, homeMeals };
}
