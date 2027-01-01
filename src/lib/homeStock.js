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
// Rough per-packet macros, used until he enters real ones. Always shown as
// estimates (verified: false). A packet's size isn't known, so these are
// deliberately middle-of-the-road.
export const ESTIMATES = {
  main: { kcal: 380, protein: 20, carbs: 30, fat: 18 },
  daal: { kcal: 230, protein: 11, carbs: 30, fat: 7 },
  carb: { kcal: 260, protein: 6, carbs: 33, fat: 11 },   // ONE paratha: counts are individual parathas, a meal uses 2
};

export function newVariety({ name, kind = "main", macros }) {
  const m = macros || ESTIMATES[kind] || ESTIMATES.main;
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
export function addDays(iso, n) {
  const d = toDate(iso); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * What is in the freezer, from the ledger alone. There is deliberately no
 * projection of leftovers and no "ahead" or "behind": he gives a lot away and
 * sometimes eats two unplanned, so a fixed rate is always wrong. The planner
 * reads `perWeekToSpread`, which is just the stock that is actually left
 * divided by the weeks that are actually left, recalculated every time.
 * Mains and daals are food packets; parathas are reported separately.
 */
export function summarise({ varieties = [], ledger = [], today, window = DEFAULT_WINDOW }) {
  const live = varieties.filter((v) => !v.archived);
  const counts = countsOf(ledger);
  const food = live.filter((v) => v.kind !== "carb");
  const carbs = live.filter((v) => v.kind === "carb");
  const packetsLeft = food.reduce((s, v) => s + Math.max(0, counts[v.id] || 0), 0);
  const carbPacketsLeft = carbs.reduce((s, v) => s + Math.max(0, counts[v.id] || 0), 0);
  const phase = today < window.start ? "before" : today > window.end ? "after" : "during";
  const from = phase === "before" ? window.start : today;
  const daysLeft = Math.max(0, daysBetween(from, window.end) + 1);
  const weeksLeft = daysLeft / 7;
  return {
    counts, packetsLeft, carbPacketsLeft, phase, weeksLeft,
    perWeekToSpread: weeksLeft > 0 ? Math.round((packetsLeft / weeksLeft) * 10) / 10 : 0,
  };
}

// ---- macros and names for a set of packets -----------------------------------

/** packets: [{ varietyId, n }]. Macros are the sum of packet macros x count. */
export function packetMacros(packets = [], varieties = []) {
  const by = Object.fromEntries(varieties.map((v) => [v.id, v]));
  const out = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const p of packets) {
    const v = by[p.varietyId]; if (!v) continue;
    for (const k of Object.keys(out)) out[k] += (Number(v[k]) || 0) * p.n;
  }
  return out;
}

/** "Butter chicken · from home", "Palak paneer + kaali daal · from home",
 *  "Butter chicken x2 · from home". Carbs shape the macros but aren't named. */
export function homeLabel(packets = [], varieties = []) {
  const by = Object.fromEntries(varieties.map((v) => [v.id, v]));
  const named = packets.filter((p) => p.n > 0 && by[p.varietyId] && by[p.varietyId].kind !== "carb");
  const parts = named.map((p, i) => {
    const nm = by[p.varietyId].name;
    const txt = i === 0 ? nm : nm.charAt(0).toLowerCase() + nm.slice(1);
    return p.n > 1 ? `${txt} x${p.n}` : txt;
  });
  if (!parts.length) { const c = packets.find((p) => by[p.varietyId]); return c ? `${by[c.varietyId].name} · from home` : "From home"; }
  return `${parts.join(" + ")} · from home`;
}

// A log row remembers which packets it used, so undo can put them back.
export const packetsToNote = (packets) => "home:" + JSON.stringify(packets.filter((p) => p.n > 0).map((p) => ({ varietyId: p.varietyId, name: p.name, n: p.n })));
export function packetsFromNote(note) {
  if (typeof note !== "string" || !note.startsWith("home:")) return null;
  try { return JSON.parse(note.slice(5)); } catch { return null; }
}

// ---- bulk entry --------------------------------------------------------------

/** One variety per line. Accepts "Palak paneer 8", "8 palak paneer", "Kaali daal x6 (daal)",
 *  "Parathas - 12". Kind comes from a bracketed word, else from the name. */
export function parseBulk(text = "") {
  const rows = [];
  for (let line of String(text).split(/\r?\n/)) {
    line = line.trim(); if (!line) continue;
    let kind = null;
    line = line.replace(/\((main|daal|dal|carb)\)/i, (_, k) => { kind = /^da/i.test(k) ? "daal" : k.toLowerCase(); return ""; }).trim();
    let count = null;
    let m = line.match(/^(\d+)\s*[x×]?\s+(.*)$/i);
    if (m) { count = Number(m[1]); line = m[2]; }
    else if ((m = line.match(/^(.*?)[\s\-–:,]*[x×]?\s*(\d+)$/i))) { count = Number(m[2]); line = m[1]; }
    const name = line.replace(/[\s\-–:,]+$/, "").trim();
    if (!name) continue;
    if (!kind) kind = /d[a]+l\b|dhal|dahl/i.test(name) ? "daal" : /parath|roti|chapati|naan/i.test(name) ? "carb" : "main";
    rows.push({ name: name.charAt(0).toUpperCase() + name.slice(1), kind, count: count ?? 0 });
  }
  return rows;
}

/**
 * The freezer packets the planner may use this week, or undefined. Placed automatically: no switch.
 * Only inside the home-meal window and only while stock is left. 3 or 4 a week, spread over the
 * packets and weeks that are actually left.
 */
export function homePlanOptions(home, { today, window = DEFAULT_WINDOW, weekStart } = {}) {
  if (!home || !home.loaded || home.needsSetup || !(home.varieties || []).length) return undefined;
  const s = summarise({ varieties: home.varieties, ledger: home.ledger || [], today, window });
  if (s.phase === "after" || s.packetsLeft <= 0) return undefined;
  const from = weekStart && weekStart > today ? weekStart : today;
  if (addDays(from, 6) < window.start) return undefined;    // the stock is not home yet
  const weeksLeft = Math.max(1, (daysBetween(from < window.start ? window.start : from, window.end) + 1) / 7);
  // Three home meals a week, paced from the stock that is really left and the weeks that are really left.
  // rice and naan take turns after the parathas: the turn comes from the week number, so it needs no stored state
  const ordinal = Math.max(0, Math.floor(daysBetween(window.start, from) / 7)) * HOME_PER_WEEK;
  // days of this week that fall inside the window (the last week may end after 31 March)
  const daysUsable = Math.max(0, Math.min(7, daysBetween(from < window.start ? window.start : from, window.end) + 1));
  return { varieties: home.varieties, counts: s.counts, perWeek: HOME_PER_WEEK, weeksLeft, auto: true, ordinal, daysUsable };
}


// ---- v2 home meals: two dishes and two parathas -------------------------------
// A dish is meat or veg and belongs to a family; a meal never holds two dishes of one family. Both are read from
// the name (no database columns), so a dish he adds himself is sorted the same way.
export const PARATHAS_PER_MEAL = 2;
export const HOME_PER_WEEK = 3;

export const dietOf = (v) => (v.kind === "daal" || /paneer|d[a]+l\b|dhal|dahl|palak|chana|aloo|veg/i.test(v.name || "") ? "veg" : "meat");
/** Butter chicken and butter paneer are one family; so are the two keemas. Anything else is its own. */
export const familyOf = (v) => (/butter/i.test(v.name || "") ? "butter" : /keema/i.test(v.name || "") ? "keema" : String(v.name || "").trim().toLowerCase());

const mk = (name, kind, count, kcal, protein) => {
  const fat = Math.round((kcal * 0.4) / 9), carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { ...newVariety({ name, kind, macros: { kcal, protein, carbs, fat } }), count };
};
/** What is in the freezer to start with (250 g packets; parathas are single). He corrects the numbers in the app. */
export const SEED = [
  mk("Butter chicken", "main", 13, 400, 30),
  mk("Chicken keema", "main", 10, 380, 35),
  mk("Beef keema", "main", 10, 480, 35),
  mk("Chicken masala", "main", 13, 380, 32),
  mk("Butter paneer", "main", 7, 550, 20),
  mk("Palak paneer", "main", 10, 350, 16),
  mk("Kaali daal", "daal", 13, 330, 14),
  mk("Parathas", "carb", 10, 260, 6),
];

const liveOf = (varieties) => varieties.filter((v) => !v.archived);
const dishesOf = (varieties, counts) => liveOf(varieties).filter((v) => v.kind !== "carb").map((v) => ({ v, n: Math.max(0, counts[v.id] || 0), diet: dietOf(v), family: familyOf(v) }));
export const paratha = (varieties) => liveOf(varieties).find((v) => v.kind === "carb");

/** How many home meals this week and how many of them get a second (veg) dish. Recomputed from the stock that is
 *  really there and the weeks that are really left, so an edit to a count re-paces everything after it. */
export function paceWeek({ varieties, counts, weeksLeft, perWeek = HOME_PER_WEEK }) {
  const ds = dishesOf(varieties, counts);
  const meat = ds.filter((d) => d.diet === "meat").reduce((s, d) => s + d.n, 0);
  const veg = ds.filter((d) => d.diet === "veg").reduce((s, d) => s + d.n, 0);
  const w = Math.max(1, weeksLeft);
  let meals = Math.min(perWeek, Math.floor(meat / w + 0.5));
  if (meals === 0 && meat > 0 && meat / w >= 0.3) meals = 1;
  let paired = Math.min(meals, Math.floor(veg / w + 0.5));
  if (meals === 0 && meat === 0 && veg >= 2) { meals = Math.min(perWeek, Math.floor(veg / 2 / w + 0.5)); paired = meals; }   // no meat left: veg with veg
  if (paired === 0 && veg > 0 && meals > 0 && veg / w >= 0.3) paired = 1;
  return { meals, paired, meat, veg };
}

/** Choose the dishes and the carb for `meals` home meals. Never two dishes of one family, never two meats:
 *  a meat dish with no veg partner gets a sweet potato side. Takes the fullest tubs first, so stock runs down evenly. */
export function composeHomeMeals({ varieties, counts, meals, paired, ordinal = 0 }) {
  const left = { ...counts };
  const ds = dishesOf(varieties, left);
  const pr = paratha(varieties);
  const out = [];
  const usedWeek = new Set();
  const best = (diet, notFamily) => ds
    .filter((d) => d.diet === diet && (left[d.v.id] || 0) > 0 && d.family !== notFamily)
    .sort((x, y) => (usedWeek.has(x.v.id) - usedWeek.has(y.v.id)) || (left[y.v.id] - left[x.v.id]))[0];
  for (let i = 0; i < meals; i++) {
    const wantVeg = i < paired;
    let a = best("meat"), b = null;
    if (!a) { a = best("veg"); if (!a) break; b = best("veg", a.family); }
    else if (wantVeg) b = best("veg", a.family);
    if (wantVeg && a && !b && a.diet === "meat") {            // the only veg left is the meat's own family: try another meat
      const alt = ds.filter((d) => d.diet === "meat" && (left[d.v.id] || 0) > 0 && d !== a).find((m) => best("veg", m.family));
      if (alt) { a = alt; b = best("veg", alt.family); }
    }
    const packets = [{ varietyId: a.v.id, name: a.v.name, n: 1 }];
    left[a.v.id]--; usedWeek.add(a.v.id);
    if (b) { packets.push({ varietyId: b.v.id, name: b.v.name, n: 1 }); left[b.v.id]--; usedWeek.add(b.v.id); }
    let carb;
    if (pr && (left[pr.id] || 0) >= PARATHAS_PER_MEAL) { packets.push({ varietyId: pr.id, name: pr.name, n: PARATHAS_PER_MEAL }); left[pr.id] -= PARATHAS_PER_MEAL; carb = "parathas"; }
    else carb = (ordinal + i) % 2 === 0 ? "rice" : "naan";     // after the parathas: jasmine rice and naan take turns
    out.push({ packets, carb, side: b ? null : "sweet_potato" });
  }
  return out;
}

/** Walk the stock forward week by week with the same pacing the planner uses: when the freezer runs out, when the
 *  parathas do, and when each dish does. Dates are the middle of the week the last one is eaten. */
export function projectStock({ varieties, ledger, today, window = DEFAULT_WINDOW, perWeek = HOME_PER_WEEK }) {
  const counts = { ...countsOf(ledger) };
  const start = today < window.start ? window.start : today;
  const totalWeeks = Math.max(0, Math.ceil((daysBetween(start, window.end) + 1) / 7));
  const emptyAt = {};
  let week = 0, lastMeal = null, meals = 0, ordinal = 0;
  for (; week < totalWeeks; week++) {
    const weeksLeft = Math.max(1, (daysBetween(addDays(start, week * 7), window.end) + 1) / 7);
    const pace = paceWeek({ varieties, counts, weeksLeft, perWeek });
    const plan = composeHomeMeals({ varieties, counts, meals: pace.meals, paired: pace.paired, ordinal });
    if (!plan.length) break;
    const date = addDays(start, week * 7 + 3);
    for (const m of plan) {
      for (const p of m.packets) {
        counts[p.varietyId] -= p.n;
        const isCarb = varieties.find((v) => v.id === p.varietyId)?.kind === "carb";
        if (!emptyAt[p.varietyId] && counts[p.varietyId] < (isCarb ? PARATHAS_PER_MEAL : 1)) emptyAt[p.varietyId] = date;
      }
      meals++; lastMeal = date;
    }
    ordinal += plan.length;
  }
  const lasts = week >= totalWeeks;
  const pr = paratha(varieties);
  return { runOut: lasts ? null : lastMeal, lastsToEnd: lasts, meals, emptyAt, parathasOutAt: pr ? emptyAt[pr.id] || null : null, left: counts };
}

/** What to warn about: anything that runs out within two weeks of `today` and before the window ends. */
export function runOutWarnings({ varieties, ledger, today, window = DEFAULT_WINDOW, perWeek = HOME_PER_WEEK }) {
  if (today > window.end) return [];
  const proj = projectStock({ varieties, ledger, today, window, perWeek });
  const horizon = addDays(today, 14);
  const out = [];
  for (const v of liveOf(varieties)) {
    const at = proj.emptyAt[v.id];
    if (at && at <= horizon && at < window.end) out.push({ varietyId: v.id, name: v.name, date: at, kind: v.kind });
  }
  return out.sort((x, y) => x.date.localeCompare(y.date));
}

/** The planning window. The start is one app-wide setting ("start_date" in Goals, default 11 Jan); a start saved
 *  earlier in the Freezer's own window is read as a fallback and moved over at boot. The end stays a Freezer setting. */
export function windowFrom(startPref, legacyWindow) {
  return { start: startPref || legacyWindow?.start || DEFAULT_WINDOW.start, end: legacyWindow?.end || DEFAULT_WINDOW.end };
}
