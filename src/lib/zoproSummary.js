// zoproSummary.js — GET /api/zopro/summary: one read-only answer for Zopro with three sections.
//   today   planned meals, what has been eaten, protein and kcal so far against the targets
//   spend   grocery spend this week and this month, the budget cap, cost per meal, eat-outs
//   trends  the last 7 and 30 days: protein-target days, streak, how the food was sourced, variety
// Pure functions over rows the route hands in; nothing here writes or logs anything. A day with nothing
// logged is not a miss: it is left out of every count and does not break a streak.
import { createHash, timingSafeEqual } from "node:crypto";
import { ZONES, DEFAULT_ZONE, localDate, slotKey, categoryOf } from "./foodTime.js";
import { addDays } from "./zopro.js";

const same = (a, b) => { const x = createHash("sha256").update(String(a)).digest(), y = createHash("sha256").update(String(b)).digest(); return timingSafeEqual(x, y); };
const r1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
export const SUMMARY_DAYS = 30;
const dayOfWeek = (date) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;   // Monday = 0

/** The calendar week (Monday first) and month a date is in. */
export const weekStartOf = (date) => addDays(date, -dayOfWeek(date));
export const monthStartOf = (date) => `${date.slice(0, 7)}-01`;

function toMeal(r, zone) {
  const tz = ZONES.includes(r.timezone) ? r.timezone : zone;
  return {
    date: localDate(new Date(r.eaten_at), tz), slot: r.meal_slot || slotKey(r.slot),
    category: r.category || categoryOf(r, null), name: String(r.meal_name || "").trim(),
    kcal: Number(r.kcal) || 0, protein: Number(r.protein) || 0,
  };
}

/** Trends over `n` days ending `today`: only days with something logged are counted. */
export function trendsFor(meals, today, n, targetProtein) {
  const from = addDays(today, -(n - 1));
  const inRange = meals.filter((m) => m.date >= from && m.date <= today);
  const byDay = {};
  inRange.forEach((m) => { (byDay[m.date] ||= { protein: 0, meals: 0 }); byDay[m.date].protein += m.protein; byDay[m.date].meals++; });
  const logged = Object.keys(byDay).sort();
  const hit = logged.filter((d) => targetProtein > 0 && byDay[d].protein >= targetProtein);
  // The streak counts back through logged days only: an unlogged day neither adds to it nor ends it.
  let streak = 0;
  for (let i = logged.length - 1; i >= 0; i--) { if (targetProtein > 0 && byDay[logged[i]].protein >= targetProtein) streak++; else break; }
  const count = (f) => inRange.filter(f).length;
  const names = new Set(inRange.filter((m) => !m.category.startsWith("out_") && m.name).map((m) => m.name.toLowerCase()));
  return {
    days: n, days_logged: logged.length, protein_target_days_hit: hit.length, protein_target_days_missed: logged.length - hit.length, current_streak: streak,
    meals_by_source: { home_cooked: count((m) => m.category === "cooked"), home_packets: count((m) => m.category === "home"), eaten_out: count((m) => m.category.startsWith("out_")) },
    distinct_meals: names.size,
  };
}

/** The whole answer. deps: { key, fetchRows(from, to), getProfile(), getPlan(date), fetchShops(fromDate) }.
 *  Returns { status, body }. */
export async function zoproSummary({ method, headers = {} }, deps, now = new Date()) {
  if (method !== "GET") return { status: 405, body: { error: "GET only" } };
  const m = /^Bearer (.+)$/.exec(headers.authorization || headers.Authorization || "");
  if (!deps.key || !m || !same(m[1], deps.key)) return { status: 401, body: { error: "unauthorised" } };

  const profile = await deps.getProfile();
  const zone = ZONES.includes(profile?.where_am_i) ? profile.where_am_i : DEFAULT_ZONE;
  const targets = { kcal: Math.round(profile?.targets?.targetKcal || 0), protein_g: Math.round(profile?.targets?.protein || 0) };
  const today = localDate(now, zone);
  const from = addDays(today, -(SUMMARY_DAYS - 1));
  const rows = await deps.fetchRows(new Date(Date.parse(`${addDays(from, -1)}T00:00:00Z`)), new Date(Date.parse(`${addDays(today, 2)}T00:00:00Z`)));
  const meals = (rows || []).filter((r) => r.eaten_at).map((r) => toMeal(r, zone));

  // today
  let planned = [];
  try {
    const plan = await deps.getPlan(today);
    planned = (plan?.days?.[today] || []).filter((x) => x && x.name).map((x) => ({ name: x.name, slot: x.slot, cook_minutes: x.eatOut && !x.home ? 0 : Math.round(Number(x.time) || 0) }));
  } catch { /* no plan: leave it empty */ }
  const eaten = meals.filter((x) => x.date === today);
  const sofar = eaten.reduce((s, x) => ({ kcal: s.kcal + x.kcal, protein_g: s.protein_g + x.protein }), { kcal: 0, protein_g: 0 });
  const todayOut = {
    planned_meals: planned,
    eaten_so_far: eaten.map((x) => ({ name: x.name, slot: x.slot, kcal: r1(x.kcal), protein_g: r1(x.protein) })),
    so_far: { kcal: r1(sofar.kcal), protein_g: r1(sofar.protein_g) },
    target: targets,
    protein_left_g: Math.max(0, r1(targets.protein_g - sofar.protein_g)),
  };

  // spend: calendar week (Monday first) and calendar month in the zone he is in
  const weekFrom = weekStartOf(today), monthFrom = monthStartOf(today);
  const lastMonthFrom = monthStartOf(addDays(monthFrom, -1));
  const shops = (await deps.fetchShops(lastMonthFrom)) || [];
  const spent = (since) => r2(shops.filter((s) => String(s.shop_date).slice(0, 10) >= since && String(s.shop_date).slice(0, 10) <= today)
    .reduce((t, s) => t + (Number(s.actual_total ?? s.estimated_total) || 0), 0));
  const weekSpend = spent(weekFrom), monthSpend = spent(monthFrom);
  const lastMonthSpend = r2(shops.filter((x) => String(x.shop_date).slice(0, 10) >= lastMonthFrom && String(x.shop_date).slice(0, 10) < monthFrom)
    .reduce((t, x) => t + (Number(x.actual_total ?? x.estimated_total) || 0), 0));
  const upToday = shops.filter((x) => String(x.shop_date).slice(0, 10) <= today).sort((a, b) => String(b.shop_date).localeCompare(String(a.shop_date)) || String(b.created_at || "").localeCompare(String(a.created_at || "")));
  const lastShop = upToday[0] ? { date: String(upToday[0].shop_date).slice(0, 10), kind: ["first", "restart", "normal"].includes(upToday[0].kind) ? upToday[0].kind : "normal",
    total_gbp: r2(upToday[0].actual_total ?? upToday[0].estimated_total), from_receipt: upToday[0].actual_total != null } : null;
  const weekMeals = meals.filter((x) => x.date >= weekFrom && x.date <= today);
  const homeMeals = weekMeals.filter((x) => !x.category.startsWith("out_")).length;
  const outs = meals.filter((x) => x.date >= weekFrom && x.date <= today && x.category.startsWith("out_"));
  const spend = {
    this_week_gbp: weekSpend, this_month_gbp: monthSpend, last_month_gbp: lastMonthSpend, shops_this_month: upToday.filter((x) => String(x.shop_date).slice(0, 10) >= monthFrom).length, last_shop: lastShop, budget_cap_gbp: Number(profile?.budget_cap) || 65,
    cost_per_meal_gbp: homeMeals ? r2(weekSpend / homeMeals) : null,
    eat_outs_this_week: { total: outs.length, healthy: outs.filter((x) => x.category === "out_healthy").length, unhealthy: outs.filter((x) => x.category === "out_unhealthy").length },
  };

  const trends = { last_7_days: trendsFor(meals, today, 7, targets.protein_g), last_30_days: trendsFor(meals, today, 30, targets.protein_g) };
  return { status: 200, body: { timezone: zone, date: today, today: todayOut, spend, trends } };
}
