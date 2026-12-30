// flexApp.js — the bridge between what the app stores and the week engine (weekOps.js).
//
// The app keeps a plan (7 days of meals), pantry rows, log rows and the freezer counts. The engine wants one
// plain state object. These two functions build it and take the plan back out, so the engine never has to
// know about rows or logs, and the app never has to know about reservations.

import { isLive } from "./quantities.js";

const DONE = new Set(["eaten", "ate_out", "skipped", "swapped"]);

/** { plan, start, today, pantry, logs, frozen, full, home, targets } -> engine state.
 *  A meal with a log row on its date has been dealt with (st: "eaten"), so it reserves nothing. */
export function engineState({ plan, start, dates, today, pantry = [], logs = {}, frozen = {}, full = {}, home = { varieties: [], counts: {} }, targets }) {
  const blocks = {};
  const days = plan.map((d, di) => ({
    ...d,
    meals: d.meals.map((m) => {
      const lg = logs[`${dates[di]}|${m.slot}`];
      if (d.blocks?.[m.slot]) blocks[`${di}|${m.slot}`] = d.blocks[m.slot];
      return lg && DONE.has(lg.status) ? { ...m, st: lg.status === "eaten" ? "eaten" : "done" } : m;
    }),
  }));
  const kitchen = {};
  for (const p of pantry) {
    if (!(Number(p.quantity) > 0)) continue;
    kitchen[p.ingredient_id] = { qty: Number(p.quantity), boughtOn: p.purchased_on || null, ...(frozen[p.ingredient_id] ? { frozenOn: frozen[p.ingredient_id] } : {}), ...(full[p.ingredient_id] ? { full: full[p.ingredient_id] } : {}) };
  }
  return { start, today, plan: days, kitchen, home, targets, blocks };
}

/** Engine state -> the plan the app stores: engine-only markers stripped, plan-ahead marks kept on the day. */
export function toPlan(state) {
  return state.plan.map((d, di) => {
    const { blocks, ...rest } = d;
    const marks = {};
    for (const [k, kind] of Object.entries(state.blocks || {})) { const [i, slot] = k.split("|"); if (+i === di) marks[slot] = kind; }
    return {
      ...rest,
      ...(Object.keys(marks).length ? { blocks: marks } : {}),
      meals: d.meals.map(({ st, portion, counted, ...m }) => m),
    };
  });
}

/** True if a meal is still planned and unspent, for showing the Change button. */
export const changeable = (meal) => isLive(meal) || Boolean(meal?.eatOut && !meal?.home) || Boolean(meal?.home);
