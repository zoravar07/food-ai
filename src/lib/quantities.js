// quantities.js — how much of each thing is in the kitchen, and how sure we are of it.
//
// Four kinds of kitchen item:
//   exact     countable things (eggs, patties, pouches, slices, fillets, sachets). The count is the truth.
//   scooped   yoghurt, granola, milk, oats. The amount is an estimate, corrected by the pre-shop check.
//   measured  weighed from the pack and used in set weights (chicken, mince, frozen veg). Treated as exact.
//   cupboard  sauces, oils, spices, condiments. Not tracked by amount: you have it or you ran out.
//
// Planned meals RESERVE their ingredients. free = in the kitchen minus reserved. Pure functions, no clock:
// every date is passed in, so the simulation can run a month in a second.

import { allIngredients, products, productFor, sauces, cookingSauces, fats } from "./foodDatabase.js";
import { parseDay, iso } from "./weeks.js";

const ing = new Map(allIngredients.map((i) => [i.id, i]));

export const SCOOPED = new Set(["greek_yoghurt", "granola", "milk", "oats"]);
const CUPBOARD = new Set([...sauces, ...cookingSauces, ...fats].map((x) => x.id));
["peri_rub", "peri_sauce", "soy_sauce", "sesame_oil_g", "olive_oil_g", "honey", "peanut_butter_g", "breadcrumbs", "flour", "pasta_sauce", "tikka_sauce", "xo_sauce"].forEach((x) => CUPBOARD.add(x));

/** Portion sizes shown when logging a meal that has scooped items. */
export const PORTIONS = { small: 0.6, normal: 1, big: 1.5 };

export function kindOf(id) {
  if (id === "whey") return "owned";
  if (SCOOPED.has(id)) return "scooped";
  if (CUPBOARD.has(id)) return "cupboard";
  const i = ing.get(id);
  if (i?.unit === "each" || i?.unit === "scoop") return "exact";
  return "measured";
}
export const isTracked = (id) => { const k = kindOf(id); return k === "exact" || k === "scooped" || k === "measured"; };

export function packSizeOf(id) {
  const p = productFor(id);
  if (!p) return 0;
  return (p.packs[p.default] || p.packs[0]).size;
}

const boughtFrozen = (id) => /frozen/i.test(ing.get(id)?.name || "") || id === "mango" || id === "berries" || id === "blueberries";

/** Days a bought item stays good. Infinity for anything that keeps (frozen, dry, cupboard). */
export function perishDays(id) {
  const k = kindOf(id);
  if (k === "cupboard" || k === "owned" || boughtFrozen(id)) return Infinity;
  const p = products[id], i = ing.get(id);
  if (p?.life !== undefined) return p.life;
  const f = i?.storageDays?.fridge ?? 0;
  if (f > 0) return f;
  return Infinity;   // dry goods (pantryLife)
}

/** Fresh meat, fish and fridge goods can go in the freezer when the date is closing in. */
export function freezable(id) {
  if (!Number.isFinite(perishDays(id))) return false;
  const p = products[id], i = ing.get(id);
  return Boolean(p?.freezable || (i?.storageDays?.freezer ?? 0) >= 30);
}
export const FREEZER_DAYS = 28;

export function addDays(date, n) { const d = parseDay(date); d.setDate(d.getDate() + n); return iso(d); }
export const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 86400000);

/** The last day a kitchen row is good: bought date + shelf life, or frozen date + 28 days. null = keeps. */
export function useByOf(id, row) {
  if (!row) return null;
  if (row.frozenOn) return addDays(row.frozenOn, FREEZER_DAYS);
  const d = perishDays(id);
  if (!Number.isFinite(d) || !row.boughtOn) return null;
  return addDays(row.boughtOn, d);
}

/** What a planned meal ties up. Cupboard items and whey are not counted. Scooped amounts scale with the portion. */
export function itemsOf(meal, factor = 1) {
  return (meal?.items || []).filter(([id]) => isTracked(id)).map(([id, q]) => [id, kindOf(id) === "scooped" ? Math.round(q * factor * 10) / 10 : q]);
}

/** A meal is "live" (reserves food) when it is a real planned meal nobody has eaten, skipped or replaced. */
export const isLive = (m) => Boolean(m && !m.st && !m.eatOut && !m.home && !m.dropped && m.items?.length);

/** Reserved amounts: every live meal on or after `fromDay` (`today` itself included). */
export function reservedMap(plan, fromDay = 0, except = null) {
  const out = {};
  plan.forEach((d, di) => {
    if (di < fromDay) return;
    d.meals.forEach((m) => {
      if (except && except.di === di && except.slot === m.slot) return;
      if (!isLive(m)) return;
      for (const [id, q] of itemsOf(m)) out[id] = (out[id] || 0) + q;
    });
  });
  return out;
}

/** free = in the kitchen minus reserved. Can go negative: that is what the next shop buys. */
export function freeMap(kitchen, plan, fromDay = 0, except = null) {
  const res = reservedMap(plan, fromDay, except), out = {};
  const ids = new Set([...Object.keys(kitchen), ...Object.keys(res)]);
  ids.forEach((id) => { out[id] = (Number(kitchen[id]?.qty) || 0) - (res[id] || 0); });
  return out;
}

/** The pre-shop check for scooped items: none / a bit / half / most, as a share of what was bought (`full`,
 *  the amount at Delivered; the whole packs that cover the current amount when that is not known). */
export const CHECK_LEVELS = { none: 0, bit: 0.15, half: 0.5, most: 0.85 };
export function fullOf(id, row) {
  if (Number(row?.full) > 0) return Number(row.full);
  const pack = packSizeOf(id) || 1;
  return pack * Math.max(1, Math.ceil((Number(row?.qty) || 0) / pack - 0.1));
}
export function applyShopCheck(kitchen, answers) {
  const next = { ...kitchen };
  for (const [id, level] of Object.entries(answers)) {
    if (!SCOOPED.has(id) || !(level in CHECK_LEVELS) || !next[id]) continue;
    next[id] = { ...next[id], qty: Math.round(fullOf(id, next[id]) * CHECK_LEVELS[level]), checked: true };
  }
  return next;
}
export const scoopedInKitchen = (kitchen) => Object.keys(kitchen).filter((id) => SCOOPED.has(id));

/** The closest of the four answers for an amount: used by the simulation to play a truthful user. */
export function levelFor(id, qty, row) {
  const share = qty / fullOf(id, row);
  return share < 0.07 ? "none" : share < 0.33 ? "bit" : share < 0.68 ? "half" : "most";
}
