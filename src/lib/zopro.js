// zopro.js — what Zopro reads: the food log grouped by the day it was eaten, in the zone it was
// eaten in. Pure functions, no storage: api/zopro/days.js feeds them rows from Supabase and the
// check script feeds them fixtures. Read-only by construction: nothing here writes.
import { createHash, timingSafeEqual } from "node:crypto";
import { ZONES, DEFAULT_ZONE, localDate, isoWithOffset, slotKey, categoryOf } from "./foodTime.js";
export * from "./foodTime.js";
export const MAX_DAYS = 31;

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const dayMs = 86400000;
export const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * dayMs).toISOString().slice(0, 10);

const same = (a, b) => { const x = createHash("sha256").update(String(a)).digest(), y = createHash("sha256").update(String(b)).digest(); return timingSafeEqual(x, y); };

const r1 = (n) => Math.round((Number(n) || 0) * 10) / 10;

/** The next planned meal still to eat today, and why, from what is left of today's targets. No AI. */
export function nextSuggestion({ plan, today, logged, targets, totals }) {
  const day = plan?.days?.[today];
  if (!day) return null;
  const order = ["Breakfast", "Lunch", "Snack", "Dinner"];
  const meal = order.map((s) => day.find((m) => m.slot === s)).find((m) => m && !m.eatOut && !m.home && !logged.has(slotKey(m.slot)));
  if (!meal) return null;
  const kcalLeft = Math.max(0, Math.round(targets.kcal - totals.kcal)), pLeft = Math.max(0, Math.round(targets.protein_g - totals.protein_g));
  return { suggestion: meal.name, reason: `${kcalLeft} kcal and ${pLeft} g protein left today; ${meal.slot.toLowerCase()} is next on the plan.` };
}

/** The whole answer. deps: { key, fetchRows(fromInstant, toInstant), getProfile(), getPlan(date) }.
 *  Returns { status, body }. */
export async function zoproDays({ method, headers = {}, query = {} }, deps, now = new Date()) {
  if (method !== "GET") return { status: 405, body: { error: "GET only" } };
  const auth = headers.authorization || headers.Authorization || "";
  const m = /^Bearer (.+)$/.exec(auth);
  if (!deps.key || !m || !same(m[1], deps.key)) return { status: 401, body: { error: "unauthorised" } };
  const { from, to } = query;
  if (!isDate(from || "") || !isDate(to || "")) return { status: 400, body: { error: "from and to must be YYYY-MM-DD" } };
  const span = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / dayMs + 1;
  if (span < 1) return { status: 400, body: { error: "to is before from" } };
  if (span > MAX_DAYS) return { status: 400, body: { error: `at most ${MAX_DAYS} days` } };

  const profile = await deps.getProfile();
  const zone = ZONES.includes(profile?.where_am_i) ? profile.where_am_i : DEFAULT_ZONE;
  const targets = { kcal: Math.round(profile.targets?.targetKcal || 0), protein_g: Math.round(profile.targets?.protein || 0) };
  // Pad a day each side: a meal eaten late in Kuala Lumpur sits on the other UTC date.
  const rows = await deps.fetchRows(new Date(Date.parse(`${addDays(from, -1)}T00:00:00Z`)), new Date(Date.parse(`${addDays(to, 2)}T00:00:00Z`)));
  const byDate = {};
  for (let i = 0; i < span; i++) byDate[addDays(from, i)] = [];
  for (const r of rows || []) {
    if (!r.eaten_at) continue;                       // logged before this existed: not backfilled
    const at = new Date(r.eaten_at), tz = ZONES.includes(r.timezone) ? r.timezone : zone;
    const d = localDate(at, tz);
    if (!byDate[d]) continue;
    byDate[d].push({ at: at.getTime(), meal: {
      id: String(r.id), time: isoWithOffset(at, tz), slot: r.meal_slot || slotKey(r.slot), category: r.category || categoryOf(r, null),
      name: r.meal_name || "", kcal: r1(r.kcal), protein_g: r1(r.protein), carbs_g: r1(r.carbs), fat_g: r1(r.fat), estimated: Boolean(r.estimated),
    } });
  }
  const days = Object.keys(byDate).sort().map((date) => {
    const meals = byDate[date].sort((a, b) => a.at - b.at).map((x) => x.meal);
    const totals = meals.reduce((s, x) => ({ kcal: s.kcal + x.kcal, protein_g: s.protein_g + x.protein_g, carbs_g: s.carbs_g + x.carbs_g, fat_g: s.fat_g + x.fat_g }), { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });
    return { date, totals: { kcal: r1(totals.kcal), protein_g: r1(totals.protein_g), carbs_g: r1(totals.carbs_g), fat_g: r1(totals.fat_g) }, meals };
  });
  const body = { timezone: zone, targets, days };
  // "next" is about today in the zone he is in now.
  const today = localDate(now, zone);
  try {
    const plan = await deps.getPlan(today);
    const dayRows = byDate[today] ? days.find((d) => d.date === today) : null;
    let todayMeals = dayRows?.meals;
    if (!todayMeals) {
      const rs = await deps.fetchRows(new Date(Date.parse(`${addDays(today, -1)}T00:00:00Z`)), new Date(Date.parse(`${addDays(today, 2)}T00:00:00Z`)));
      todayMeals = (rs || []).filter((r) => r.eaten_at && localDate(new Date(r.eaten_at), ZONES.includes(r.timezone) ? r.timezone : zone) === today).map((r) => ({ slot: r.meal_slot || slotKey(r.slot), kcal: Number(r.kcal) || 0, protein_g: Number(r.protein) || 0 }));
    }
    const tot = todayMeals.reduce((s, x) => ({ kcal: s.kcal + x.kcal, protein_g: s.protein_g + x.protein_g }), { kcal: 0, protein_g: 0 });
    const next = nextSuggestion({ plan, today, logged: new Set(todayMeals.map((x) => x.slot)), targets, totals: tot });
    if (next) body.next = next;
  } catch { /* no plan available: leave "next" out */ }
  return { status: 200, body };
}
