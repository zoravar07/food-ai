// homeStock.js — the freezer stock of home-cooked packets. Pure logic, no
// storage: store.js saves it, the Home screen shows it, the planner reads it.
//
// The count of a variety is the SUM of its ledger entries, never a stored
// number, so the count and the history can't disagree.
//
// Kinds: "main" (a curry or paneer dish), "daal" (goes beside a main), and
// "carb" (parathas). Carbs are stock, but they are never a meal and never count
// toward the home-meal rate.

export const KINDS = [["main", "Main"], ["daal", "Daal"], ["carb", "Carb"]];
export const REASONS = {
  start: "Starting count",
  eaten: "Eaten",
  gave_away: "Gave away",
  binned: "Binned",
  got_more: "Got more",
  correction: "Correction",
};
// Reasons he can pick when adjusting by hand, and the direction each one goes.
export const ADJUST = [
  { reason: "gave_away", label: "Gave away", sign: -1 },
  { reason: "binned", label: "Binned", sign: -1 },
  { reason: "got_more", label: "Got more", sign: 1 },
  { reason: "correction", label: "Correction", sign: 0 },   // either way
];

export const DEFAULT_WINDOW = { start: "2027-01-11", end: "2027-03-31" };
// Until there is a week of real eating to measure, assume 3.5 home meals a
// week and a little over one packet each (one main, occasionally a daal too).
export const BASELINE_MEALS_PER_WEEK = 3.5;
export const BASELINE_PACKETS_PER_MEAL = 1.1;
export const BASELINE_PACKETS_PER_WEEK = BASELINE_MEALS_PER_WEEK * BASELINE_PACKETS_PER_MEAL;

// Rough per-packet macros, used until he enters real ones. Always shown as
// estimates (verified: false). A packet's size isn't known, so these are
// deliberately middle-of-the-road.
export const ESTIMATES = {
  main: { kcal: 380, protein: 20, carbs: 30, fat: 18 },
  daal: { kcal: 230, protein: 11, carbs: 30, fat: 7 },
  carb: { kcal: 420, protein: 9, carbs: 56, fat: 17 },   // one packet = 2 parathas
};

export function newVariety({ name, kind = "main" }) {
  const m = ESTIMATES[kind] || ESTIMATES.main;
  return { name: String(name || "").trim(), kind, ...m, verified: false, archived: false };
}

/** Packets in stock per variety id. Entries for deleted varieties are ignored. */
export function countsOf(ledger = []) {
  const out = {};
  for (const e of ledger) out[e.variety_id] = (out[e.variety_id] || 0) + Number(e.delta || 0);
  return out;
}

/** Throws if applying `delta` would take a variety below zero. */
export function checkAdjust(counts, varietyId, delta) {
  const now = counts[varietyId] || 0;
  if (!Number.isInteger(delta) || delta === 0) throw new Error("Enter a whole number of packets.");
  if (now + delta < 0) throw new Error(`Only ${now} left, can't take off ${-delta}.`);
}

/** The ledger rows a home meal writes when logged as eaten. Same date and slot
 *  always means the same rows, so logging twice can't take stock off twice. */
export function eatenEntries({ date, slot, packets = [] }) {
  return packets.filter((p) => p.n > 0).map((p) => ({
    variety_id: p.varietyId, variety_name: p.name, delta: -p.n, reason: "eaten", log_date: date, slot, note: null,
  }));
}
export const alreadyEaten = (ledger, date, slot) => ledger.some((e) => e.reason === "eaten" && e.log_date === date && e.slot === slot);

const DAY = 86400000;
const toDate = (s) => new Date(`${s}T00:00:00Z`);
const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / DAY);

/**
 * Everything the screen says about pace. `today` is an ISO date.
 * Only mains and daals are counted as packets of food. Parathas are reported
 * separately.
 */
export function summarise({ varieties = [], ledger = [], today, window = DEFAULT_WINDOW }) {
  const live = varieties.filter((v) => !v.archived);
  const counts = countsOf(ledger);
  const food = live.filter((v) => v.kind !== "carb");
  const carbs = live.filter((v) => v.kind === "carb");
  const packetsLeft = food.reduce((s, v) => s + Math.max(0, counts[v.id] || 0), 0);
  const carbPacketsLeft = carbs.reduce((s, v) => s + Math.max(0, counts[v.id] || 0), 0);

  const phase = today < window.start ? "before" : today > window.end ? "after" : "during";
  const from = today < window.start ? window.start : today;
  const daysLeft = Math.max(0, daysBetween(from, window.end) + 1);
  const weeksLeft = daysLeft / 7;

  // Logged pace: food packets eaten in the last 14 days, but only days inside the window.
  const foodIds = new Set(food.map((v) => v.id));
  const since = phase === "before" ? window.start : [window.start, addDays(today, -13)].sort().pop();
  const eaten = ledger.filter((e) => e.reason === "eaten" && foodIds.has(e.variety_id) && e.log_date >= since && e.log_date <= today)
    .reduce((s, e) => s - Number(e.delta), 0);
  const daysObserved = phase === "before" ? 0 : Math.min(14, daysBetween(window.start, today) + 1);
  const logged = daysObserved >= 7;
  const perWeek = logged ? (eaten / daysObserved) * 7 : BASELINE_PACKETS_PER_WEEK;

  const weeksAtRate = perWeek > 0 ? packetsLeft / perWeek : Infinity;
  const leftoverAtEnd = Math.max(0, Math.round(packetsLeft - perWeek * weeksLeft));
  const paceNeeded = weeksLeft > 0 ? packetsLeft / weeksLeft : 0;
  const runsOutOn = Number.isFinite(weeksAtRate) ? addDays(from, Math.round(weeksAtRate * 7)) : null;

  return {
    counts, packetsLeft, carbPacketsLeft, phase, weeksLeft,
    rate: { perWeek: Math.round(perWeek * 10) / 10, source: logged ? "logged" : "assumed" },
    weeksAtRate: Number.isFinite(weeksAtRate) ? Math.round(weeksAtRate * 10) / 10 : null,
    runsOutOn, leftoverAtEnd,
    paceNeeded: Math.round(paceNeeded * 10) / 10,
    aheadOfPace: packetsLeft > perWeek * weeksLeft + 0.5,
  };
}

export function addDays(iso, n) {
  const d = toDate(iso); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
