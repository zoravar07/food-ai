// foodTime.js — zones, local dates and offsets for the food log. No Node imports: the browser uses it
// to stamp each log, and the Zopro feed uses it to group them.

export const ZONES = ["Europe/London", "Asia/Kuala_Lumpur"];
export const DEFAULT_ZONE = "Europe/London";

const parts = (instant, tz) => {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  return Object.fromEntries(f.formatToParts(instant).map((p) => [p.type, p.value]));
};
/** Minutes the zone is ahead of UTC at that instant (DST-aware). */
export function offsetMinutes(instant, tz) {
  const p = parts(instant, tz);
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60000);
}
/** The calendar date (YYYY-MM-DD) it is in `tz` at that instant. */
export function localDate(instant, tz) { const p = parts(instant, tz); return `${p.year}-${p.month}-${p.day}`; }
/** "2027-02-02T07:30:00+08:00": the instant written in that zone's own clock, offset included. */
export function isoWithOffset(instant, tz) {
  const p = parts(instant, tz), off = offsetMinutes(instant, tz);
  const sign = off < 0 ? "-" : "+", a = Math.abs(off);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${sign}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
}
/** Noon on `date` in `tz`, as an instant: what a log of a past day is stamped with. */
export function zonedNoon(date, tz) {
  const [y, m, d] = date.split("-").map(Number);
  let t = Date.UTC(y, m - 1, d, 12);
  for (let i = 0; i < 3; i++) t = Date.UTC(y, m - 1, d, 12) - offsetMinutes(new Date(t), tz) * 60000;
  return new Date(t);
}
/** When a log row was eaten: now if it is for today in `tz`, otherwise noon that day. */
export function eatenAtFor(date, tz, now = new Date()) {
  return localDate(now, tz) === date ? now : zonedNoon(date, tz);
}

export const slotKey = (slot) => ({ Breakfast: "breakfast", Lunch: "lunch", Dinner: "dinner" }[slot] || "snack");

/** What kind of food it was, from how it was logged. `outKind` is the healthy/unhealthy choice. */
export function categoryOf({ status, note }, outKind) {
  if (status === "ate_out") return outKind === "healthy" ? "out_healthy" : "out_unhealthy";
  if (status === "swapped" || String(note || "").startsWith("home:")) return "home";
  return "cooked";
}

