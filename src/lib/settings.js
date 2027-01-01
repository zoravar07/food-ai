// settings.js — the one Settings screen's values, their defaults, and how they reach the planner.
// Stored as one object under the `plan_settings` pref (this device, and the profile row once it has the
// column). No new database columns: see store.savePref. Everything the screen shows is read by the planner.
import { PLANNER_DEFAULTS } from "./mealPlanner.js";
import { DAY_NAMES } from "./weeks.js";

export const SETTINGS_DEFAULTS = {
  cookWeeknight: PLANNER_DEFAULTS.cookWeeknight,          // longest cook, Mon-Fri, minutes
  cookWeekend: PLANNER_DEFAULTS.cookWeekend,              // longest cook, Sat and Sun
  cookMinWeeknight: PLANNER_DEFAULTS.cookMinWeeknight,    // shortest lunch or dinner, Mon-Fri (0: no minimum)
  cookMinWeekend: PLANNER_DEFAULTS.cookMinWeekend,        // shortest lunch or dinner, Sat and Sun
  slots: { Breakfast: true, Lunch: true, Dinner: true },  // which meals get planned
  onceInAWhile: ["gnocchi", "gochujang"],                 // planned at most once every 2-3 weeks
  onceGapDays: 17,                                        // about 2.5 weeks between them
  spice: PLANNER_DEFAULTS.spice,                          // 1 mild, 2 medium, 3 hot (anything)
  repeatDays: PLANNER_DEFAULTS.repeatDays,                // the same meal not twice within this many days
  homePerWeek: null,                                      // null: as many as the freezer allows (3-4), else 0-5
  deliveryDay: "Tue",                                     // where the first week starts
  budget: 65,
};
export const SPICE_LABELS = [[1, "Mild"], [2, "Medium"], [3, "Hot"]];
export const REPEAT_CHOICES = [[2, "2 days"], [3, "3 days"], [5, "5 days"], [7, "A week"]];

/** What is saved, topped up with defaults and kept in range. Unknown or junk values fall back. */
export function normaliseSettings(saved = {}, budget) {
  const s = saved && typeof saved === "object" ? saved : {};
  const n = (v, lo, hi, d) => (Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Math.round(Number(v)) : d);
  return {
    cookWeeknight: n(s.cookWeeknight, 5, 120, SETTINGS_DEFAULTS.cookWeeknight),
    cookWeekend: n(s.cookWeekend, 5, 180, SETTINGS_DEFAULTS.cookWeekend),
    cookMinWeeknight: n(s.cookMinWeeknight, 0, 120, SETTINGS_DEFAULTS.cookMinWeeknight),
    cookMinWeekend: n(s.cookMinWeekend, 0, 180, SETTINGS_DEFAULTS.cookMinWeekend),
    slots: { ...SETTINGS_DEFAULTS.slots, ...(s.slots || {}) },
    onceInAWhile: Array.isArray(s.onceInAWhile) ? s.onceInAWhile.map((x) => String(x).trim().toLowerCase().replace(/\s+/g, "_")).filter(Boolean) : SETTINGS_DEFAULTS.onceInAWhile,
    onceGapDays: n(s.onceGapDays, 7, 60, SETTINGS_DEFAULTS.onceGapDays),
    spice: [1, 2, 3].includes(Number(s.spice)) ? Number(s.spice) : SETTINGS_DEFAULTS.spice,
    repeatDays: n(s.repeatDays, 1, 14, SETTINGS_DEFAULTS.repeatDays),
    homePerWeek: s.homePerWeek === null || s.homePerWeek === undefined || s.homePerWeek === "" ? null : n(s.homePerWeek, 0, 5, null),
    deliveryDay: DAY_NAMES.includes(s.deliveryDay) ? s.deliveryDay : SETTINGS_DEFAULTS.deliveryDay,
    budget: Number(budget) > 0 ? Number(budget) : SETTINGS_DEFAULTS.budget,
  };
}

/** Whole days between two ISO dates. */
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

/** Is one "once in a while" meal due in the week starting `weekStart`? `lastPlanned` maps ingredient -> the
 *  week start it last appeared in. Due when nothing on the list has appeared for `onceGapDays`. */
export function rareDue(settings, lastPlanned = {}, weekStart) {
  const list = settings.onceInAWhile || [];
  if (!list.length || !weekStart) return false;
  const last = list.map((id) => lastPlanned[id]).filter(Boolean).sort().pop();
  return !last || daysBetween(last, weekStart) >= settings.onceGapDays;
}

/** What the planner needs. `home` is the freezer options from homePlanOptions (or null). */
export function plannerSettings(settings, { lastPlanned = {}, weekStart } = {}) {
  return { ...settings, rareDue: rareDue(settings, lastPlanned, weekStart) };
}

/** The freezer options with the home meals a week he asked for, never more than the stock allows. */
export function withHomePerWeek(home, settings) {
  if (!home || settings.homePerWeek === null) return home;
  return { ...home, perWeek: settings.homePerWeek };
}

/** The date of the next `dayName` on or after `from` (an ISO date). */
export function nextWeekday(dayName, from) {
  const want = DAY_NAMES.indexOf(dayName);
  const d = new Date(`${from}T00:00:00Z`);
  const add = (want - d.getUTCDay() + 7) % 7;
  return new Date(d.getTime() + add * 86400000).toISOString().slice(0, 10);
}
