// src/lib/store.js
// All persistence lives here. If Supabase isn't configured yet the app still runs,
// falling back to in-memory state so nothing crashes before setup is complete.

import { ZONES, DEFAULT_ZONE, eatenAtFor, slotKey, categoryOf } from "./foodTime.js";
import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && key);

/** The auth library deletes the saved session whenever a token refresh gets an
 *  error response it doesn't recognise as an outage. A paused project answers
 *  540, which isn't on its outage list, so opening the app while the database
 *  slept signed him out for good. Any 5xx, 408 or 429 from the auth server is
 *  now thrown as a network failure instead: the session stays saved and the
 *  refresh is tried again. Only a real "this refresh token is invalid" (a 4xx
 *  with an answer) can still end a session. */
function authFetch(input, init) {
  return fetch(input, init).then((res) => {
    const u = typeof input === "string" ? input : input?.url || "";
    if (u.includes("/auth/v1/") && (res.status >= 500 || res.status === 408 || res.status === 429)) {
      throw new TypeError(`the database isn't answering (${res.status})`);
    }
    return res;
  });
}

export const supabase = isConfigured
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true }, global: { fetch: authFetch } })
  : null;

/** Whether this device still holds a session, whatever the server says right
 *  now. A failed refresh on launch (no signal, a slow first request) makes
 *  getSession() return null while the session is still saved, and that null
 *  used to put the sign-in screen up. */
export function hasSavedSession() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (/^sb-.+-auth-token$/.test(k) && (localStorage.getItem(k) || "").includes("refresh_token")) return true;
    }
  } catch {}
  return false;
}

// ---------- Auth ----------
// Every table now carries user_id with `default auth.uid()`, and RLS filters
// reads to the signed-in user, so queries below don't need a user filter — the
// database applies it. The anon key is public by design; the policies are what
// make it safe, and until now they permitted everything to everyone.

export async function getSession() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data?.session || null;
}

export function onAuthChange(fn) {
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange((_e, session) => fn(session));
  return () => data?.subscription?.unsubscribe();
}

export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.session;
}

export async function signUp(email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  return data.session;   // null when the project requires email confirmation
}

export async function signOut() {
  if (!supabase) return;
  await supabase.auth.signOut();
  // The service worker caches Supabase reads for offline use; leaving them
  // behind would show one account's data to the next person to sign in.
  try {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.endsWith("-data")).map((n) => caches.delete(n)));
  } catch {}
}

const OWNED = ["profile", "weeks", "meal_logs", "pantry", "grocery_shops", "custom_items", "rules", "have_enough"];   // home_* tables are new: they never have orphan rows

/** Rows written before there were accounts have a null user_id. The transitional
 *  policy lets the signed-in user see and claim them; this runs once on first
 *  authenticated boot so nothing has to be backfilled by hand. */
export async function adoptOrphanRows(userId) {
  if (!supabase || !userId) return 0;
  let claimed = 0;
  for (const table of OWNED) {
    const { data, error } = await supabase.from(table).update({ user_id: userId }).is("user_id", null).select("*", { count: "exact" });
    if (!error && data) claimed += data.length;
  }
  return claimed;
}

// In-memory fallback so the UI works before Supabase is wired up
const memory = { homeVarieties: [], homeLog: [], weeks: [], logs: [], shops: [], pantry: [], custom: [], supplements: [], staples: [], haveEnough: [], rules: [], profile: null };

// Weeks start on the day of the last shop; weeks.js owns that definition and
// App resolves the anchor. Nothing in the store needs to know it.
import { iso } from "./weeks.js";
import { newVariety, checkAdjust, countsOf, eatenEntries, alreadyEaten } from "./homeStock.js";

// ---------- Profile (editable settings) ----------
export const DEFAULT_PROFILE = {
  age: 19, height_cm: 185, weight_kg: 72.5, sex: "male",
  training_days: 5, goal: "recomp", budget_cap: 65,
  meals_per_day: 4, max_cook_minutes: 30, dislikes: ["corn", "peas"], notes: "",
};

// Settings that need a profile column the database may not have yet
// (eat_out, hob_overrides). They're always kept on this device, and in the
// profile row too once the column exists; the row wins when it has a value.
// Retired: eating out is marked per meal now, never as a weekly guess. Kept so
// old saved profiles that still carry the pref are read without breaking.
export const DEFAULT_EAT_OUT = [];
const PREFS = "hv-prefs";
function localPrefs() {
  try { return JSON.parse(localStorage.getItem(PREFS) || "{}"); } catch { return {}; }
}
export function prefFrom(profile, key, fallback) {
  return profile?.[key] ?? localPrefs()[key] ?? fallback;
}
export async function savePref(key, value) {
  try { localStorage.setItem(PREFS, JSON.stringify({ ...localPrefs(), [key]: value })); } catch {}
  try { await saveProfile({ [key]: value }); } catch {}   // column not added yet: device copy stands
}

export async function getProfile() {
  if (!supabase) return memory.profile || DEFAULT_PROFILE;
  // RLS narrows this to the signed-in user's row; `id = 1` was the single-user
  // convention and would have collided the moment a second account existed.
  const { data, error } = await supabase.from("profile").select("*").limit(1).maybeSingle();
  if (error) throw error;
  // The old default was £68; the hard cap is now £65. Any other saved figure is his own and stays.
  return data ? withPeasDisliked({ ...data, budget_cap: data.budget_cap === 68 ? 65 : data.budget_cap }) : DEFAULT_PROFILE;
}

// Plain peas were dropped from the food list and added to his dislikes. A profile
// saved before that is topped up once; if he later removes the dislike it stays removed.
const PEAS_FLAG = "hv-peas-disliked";
function withPeasDisliked(p) {
  try { if (localStorage.getItem(PEAS_FLAG)) return p; } catch {}
  const dislikes = Array.from(new Set([...(p.dislikes || []), "peas"]));
  try { localStorage.setItem(PEAS_FLAG, "1"); } catch {}
  if (dislikes.length !== (p.dislikes || []).length) saveProfile({ dislikes }).catch(() => { try { localStorage.removeItem(PEAS_FLAG); } catch {} });
  return { ...p, dislikes };
}

/** Plans saved while peas existed still open: the peas become broccoli, and the
 *  two renamed meals keep their recipes. Anything without peas passes through untouched. */
const LEGACY = [['"peas"', '"broccoli"'], ["burger_peas", "burger_greens"],
  ["Chicken & pea egg-fried rice", "Chicken & broccoli egg-fried rice"],
  ["Beef burger in a brioche bun with peas", "Beef burger in a brioche bun with broccoli"],
  ["Creamy chicken, pea & spinach rigatoni", "Creamy chicken, broccoli & spinach rigatoni"]];
export function migratePlan(row) {
  if (!row?.plan) return row;
  let s = JSON.stringify(row.plan);
  if (!/peas|pea &|pea egg/.test(s)) return row;
  for (const [a, b] of LEGACY) s = s.split(a).join(b);
  return { ...row, plan: JSON.parse(s) };
}

export async function saveProfile(fields) {
  if (!supabase) { memory.profile = { ...(memory.profile || DEFAULT_PROFILE), ...fields }; return memory.profile; }
  const { data, error } = await supabase
    .from("profile").upsert({ ...fields, updated_at: new Date().toISOString() }, { onConflict: "user_id" })
    .select().single();
  if (error) throw error;
  return data;
}

export async function addDislike(item) {
  const p = await getProfile();
  const next = Array.from(new Set([...(p.dislikes || []), item.toLowerCase().trim()]));
  return saveProfile({ dislikes: next });
}

export async function removeDislike(item) {
  const p = await getProfile();
  const next = (p.dislikes || []).filter((d) => d !== item.toLowerCase().trim());
  return saveProfile({ dislikes: next });
}

// ---------- Rules & cravings ----------
export async function getRules() {
  if (!supabase) return memory.rules || [];
  const { data, error } = await supabase.from("rules").select("*").eq("active", true).order("created_at");
  if (error) throw error;
  return data || [];
}

export async function addRule(text, kind = "standing") {
  const row = { text, kind, active: true };
  if (!supabase) { memory.rules = [...(memory.rules || []), { ...row, id: crypto.randomUUID() }]; return row; }
  const { data, error } = await supabase.from("rules").insert(row).select().single();
  if (error) throw error;
  return data;
}

export async function removeRule(id) {
  if (!supabase) { memory.rules = (memory.rules || []).filter((r) => r.id !== id); return; }
  const { error } = await supabase.from("rules").delete().eq("id", id);
  if (error) throw error;
}

/** Remove a rule by fuzzy text match — lets the AI say "drop the Friday burger thing". */
export async function removeRuleByText(fragment) {
  const rules = await getRules();
  const frag = fragment.toLowerCase();
  const hit = rules.find((r) => r.text.toLowerCase().includes(frag) || frag.includes(r.text.toLowerCase()));
  if (hit) { await removeRule(hit.id); return hit; }
  return null;
}

/** Retire specific rules by id. Cravings are spent when they actually land in a
 *  plan; this used to delete every craving whenever anything was generated. */
export async function removeRules(ids = []) {
  if (!ids.length) return;
  if (!supabase) { memory.rules = (memory.rules || []).filter((r) => !ids.includes(r.id)); return; }
  const { error } = await supabase.from("rules").delete().in("id", ids);
  if (error) throw error;
}

// ---------- Weeks ----------
// A week is identified by its start date, but you can generate several plans for
// the same week. Each new one is stored with a version so the old one survives.
export async function saveWeekVersion(weekStart, plan, targets, budgetCap) {
  if (!supabase) {
    memory.weeks = (memory.weeks || []).map((w) => (w.week_start === weekStart ? { ...w, status: "archived" } : w));
    memory.weeks.unshift({ id: crypto.randomUUID(), week_start: weekStart, plan, targets, budget_cap: budgetCap, status: "draft", created_at: new Date().toISOString() });
    return memory.weeks[0];
  }

  // A fresh plan replaces whatever was there for that week, so the old one
  // archives rather than lingering as a second live plan. If that week had
  // already been shopped the food is still in the kitchen, so the replacement
  // inherits that — regenerating a plan doesn't un-buy the groceries.
  let row = { week_start: weekStart, plan, targets, budget_cap: budgetCap };
  if (await statusAvailable()) {
    const prior = await supabase.from("weeks").select("status, shopped_at").eq("week_start", weekStart).eq("status", "active").limit(1);
    const wasShopped = prior.data?.[0];
    await supabase.from("weeks").update({ status: "archived" }).eq("week_start", weekStart);
    row = wasShopped
      ? { ...row, status: "active", shopped_at: wasShopped.shopped_at }
      : { ...row, status: "draft" };
  }
  const { data, error } = await supabase.from("weeks").insert(row).select().single();
  if (!error) return data;

  // 23505 means the original one-plan-per-week constraint is somehow back. The
  // old handling moved the existing row to a RANDOM date up to eight years in
  // the past so the insert could proceed: two archives could collide on the same
  // date, and an archived plan could land on a date the app reads as "last week".
  // Status is how a superseded plan steps aside now, so a collision here means
  // the schema is wrong and should say so rather than scattering dates.
  if (error.code === "23505") {
    throw new Error("weeks.week_start still has a unique constraint — run the v1 block in supabase_schema.sql (alter table weeks drop constraint weeks_week_start_key)");
  }
  throw error;
}

// ---------- Shop state (schema v3) ----------
// Which weeks have actually been shopped for. Until the v3 migration is run the
// column isn't there, so every status-aware call degrades to the old date-only
// behaviour rather than erroring — the app keeps working either way.
let hasStatus = null;
async function statusAvailable() {
  if (hasStatus !== null) return hasStatus;
  if (!supabase) { hasStatus = true; return true; }
  const { error } = await supabase.from("weeks").select("status").limit(1);
  // Only a missing column means "old schema". Any other failure (no signal,
  // an expired token, the database waking up) used to be cached as false for
  // the rest of the session, so one bad first request made the app forget
  // every shop and open on "Your first week" with the wrong dates.
  if (error && !/status|42703|PGRST204/i.test(`${error.code} ${error.message}`)) throw error;
  hasStatus = !error;
  if (!hasStatus) console.warn("weeks.status missing — run the v3 block in supabase_schema.sql");
  return hasStatus;
}

/** Weeks that have been shopped for, newest first, with the date it happened —
 *  the Shop tab says "✓ Bought Sunday" rather than just "bought". */
export async function getShoppedWeeks(limit = 20) {
  if (!supabase) {
    return (memory.weeks || []).filter((w) => w.status === "active")
      .map((w) => ({ week_start: w.week_start, shopped_at: w.shopped_at || null }));
  }
  if (!(await statusAvailable())) return [];
  const { data, error } = await supabase
    .from("weeks").select("week_start, shopped_at").eq("status", "active")
    .order("week_start", { ascending: false }).limit(limit);
  // Thrown, not swallowed: an empty list here reads as "never shopped", which
  // moves the whole week calendar.
  if (error) throw error;
  return data || [];
}

/** "I'm shopping today": the plan for the week that starts today becomes the
 *  live one straight away, so the calendar follows without waiting for
 *  "Groceries done". It's marked active but not bought (no shopped_at): the
 *  anchor comes from the newest active week, and being bought comes from
 *  shopped_at, which only "Groceries done" sets. */
export async function startWeek(weekStart, plan, targets, budgetCap) {
  const row = await saveWeekVersion(weekStart, plan, targets, budgetCap);
  if (!supabase) { row.status = "active"; return row; }
  if (!(await statusAvailable())) return row;
  const { error } = await supabase.from("weeks").update({ status: "active" }).eq("id", row.id);
  if (error) throw error;
  return { ...row, status: "active" };
}

/** Remove a plan that was only ever a draft for `weekStart` (the gap days before a later delivery, once the date changes). */
export async function deleteDraftWeek(weekStart) {
  if (!supabase) { memory.weeks = (memory.weeks || []).filter((w) => !(w.week_start === weekStart && w.status !== "active")); return; }
  await supabase.from("weeks").delete().eq("week_start", weekStart).neq("status", "active");
}

/** Undo of "Groceries done" — the shop didn't happen after all. Without this the
 *  pantry was restored but the week stayed marked bought, so the Shop tab moved
 *  on to next week and the list you'd just un-bought was unreachable. */
export async function unmarkWeekShopped(shopDate, restoreKey) {
  // The shop is undone in full, including the re-key: the plan goes back to the
  // week it was generated for, so the anchor falls back to the shop before it.
  if (!supabase) {
    memory.weeks = (memory.weeks || []).map((w) => (w.week_start === shopDate && w.status === "active"
      ? { ...w, week_start: restoreKey || w.week_start, status: restoreKey === shopDate ? "active" : "draft", shopped_at: null } : w));
    return;
  }
  if (!(await statusAvailable())) return;
  // A week started with "I'm shopping today" stays the live week after an
  // undo; only the bought mark goes. A plan that was merely re-dated falls
  // back to the draft it was.
  const patch = { status: restoreKey === shopDate ? "active" : "draft", shopped_at: null };
  if (restoreKey) patch.week_start = restoreKey;
  await supabase.from("weeks").update(patch).eq("week_start", shopDate).eq("status", "active");
}

/** "Groceries done" — this plan is now the one being eaten from, and the week
 *  starts today because today is when he shopped. Re-keying to the shop date is
 *  what makes the cycle follow him instead of a weekday: the plan stays
 *  reachable at week_start, and week_start is the anchor. */
export async function markWeekShopped(weekStart, shopDate) {
  const when = shopDate || new Date().toISOString().slice(0, 10);
  if (!supabase) {
    memory.weeks = (memory.weeks || []).map((w) =>
      w.week_start === weekStart ? { ...w, week_start: when, status: "active", shopped_at: new Date().toISOString() } : w);
    return;
  }
  if (!(await statusAvailable())) return;
  const current = await getWeek(weekStart);
  if (!current?.id) return;
  // Older plans for the same week step aside so only one is ever the live one.
  await supabase.from("weeks").update({ status: "archived" }).eq("week_start", weekStart).neq("id", current.id);
  await supabase.from("weeks")
    .update({ week_start: when, status: "active", shopped_at: new Date().toISOString() })
    .eq("id", current.id);
}

/** Edit the live plan for a week in place — a swapped meal refines the plan
 *  that's already there rather than becoming a new one, so history holds each
 *  plan he GENERATED, not a near-identical row per meal change. Generation goes
 *  through saveWeekVersion, which archives the old plan and inserts a new one;
 *  the two are not interchangeable and each says so. */
export async function saveWeek(weekStart, plan, targets, budgetCap) {
  if (!supabase) {
    // This edited memory.weeks[0] regardless of weekStart, so an edit aimed at
    // next week rewrote whichever plan happened to be newest.
    const at = memory.weeks.findIndex((w) => w.week_start === weekStart);
    if (at >= 0) { memory.weeks[at] = { ...memory.weeks[at], plan }; return memory.weeks[at]; }
    return saveWeekVersion(weekStart, plan, targets, budgetCap);
  }
  const existing = await getWeek(weekStart);
  if (existing?.id) {
    const { data, error } = await supabase.from("weeks").update({ plan }).eq("id", existing.id).select().single();
    if (error) throw error;
    return data;
  }
  return saveWeekVersion(weekStart, plan, targets, budgetCap);
}

export async function getWeek(weekStart) {
  if (!supabase) {
    const rows = memory.weeks.filter((w) => w.week_start === weekStart);
    return migratePlan(rows.find((w) => w.status !== "archived") || rows[0] || null);
  }
  // A week can hold several saved plans. Prefer the live one: reading the newest
  // row regardless of status could hand back a superseded plan and let an edit
  // land on it, which is the same class of mistake as editing the wrong week.
  if (await statusAvailable()) {
    const live = await supabase
      .from("weeks").select("*").eq("week_start", weekStart).neq("status", "archived")
      .order("created_at", { ascending: false }).limit(1);
    if (!live.error && live.data?.[0]) return migratePlan(live.data[0]);
  }
  const { data, error } = await supabase
    .from("weeks").select("*").eq("week_start", weekStart)
    .order("created_at", { ascending: false }).limit(1);
  if (error) throw error;
  return migratePlan(data?.[0] || null);
}

export async function listWeeks(limit = 20) {
  if (!supabase) return memory.weeks;
  const { data, error } = await supabase
    .from("weeks").select("id, week_start, plan, targets, created_at")
    .order("created_at", { ascending: false }).limit(limit);
  if (error) throw error;
  return (data || []).map(migratePlan);
}

// ---------- Meal logs ----------
// Where he is decides which clock a log is stamped in. The app sets it from Goals ("Where am I").
let logZone = DEFAULT_ZONE;
export function setLogZone(z) { logZone = ZONES.includes(z) ? z : DEFAULT_ZONE; }
export const getLogZone = () => logZone;

/** `outKind` (healthy | unhealthy) is asked for in the Ate out dialog. `estimated` marks a guess: ate-out
 *  rows and home packets are always estimates, a typed manual entry only when he says so. */
export async function logMeal({ date, slot, status, mealName, kcal, protein, carbs, fat, note, outKind, estimated, eatenAt }) {
  const category = categoryOf({ status, note }, outKind);
  const row = { log_date: date, slot, status, meal_name: mealName, kcal, protein, carbs, fat, note,
    eaten_at: (eatenAt || eatenAtFor(date, logZone)).toISOString(), timezone: logZone, meal_slot: slotKey(slot), category,
    estimated: Boolean(estimated) || status === "ate_out" || category === "home" };
  if (!supabase) {
    memory.logs = memory.logs.filter((l) => !(l.log_date === date && l.slot === slot)).concat(row);
    return row;
  }
  let { data, error } = await supabase.from("meal_logs").upsert(row, { onConflict: "user_id,log_date,slot" }).select().single();
  if (error && /eaten_at|timezone|meal_slot|category|estimated/.test(error.message || "")) {
    // The Zopro columns are not in this database yet (docs/v2/zopro_logs.sql): log the old way rather than lose the meal.
    const { eaten_at, timezone, meal_slot, category: _c, estimated: _e, ...legacy } = row;
    ({ data, error } = await supabase.from("meal_logs").upsert(legacy, { onConflict: "user_id,log_date,slot" }).select().single());
  }
  if (error) throw error;
  return data;
}

/** Un-log a meal. Clearing only ever happened in React state before, so the row
 *  survived in the database and came straight back on the next reload. */
export async function clearMeal(date, slot) {
  if (!supabase) {
    memory.logs = memory.logs.filter((l) => !(l.log_date === date && l.slot === slot));
    return;
  }
  const { error } = await supabase.from("meal_logs").delete().eq("log_date", date).eq("slot", slot);
  if (error) throw error;
}

export async function getLogsForRange(startDate, endDate) {
  if (!supabase) return memory.logs.filter((l) => l.log_date >= startDate && l.log_date <= endDate);
  const { data, error } = await supabase
    .from("meal_logs").select("*").gte("log_date", startDate).lte("log_date", endDate);
  if (error) throw error;
  return data || [];
}

// ---------- Grocery shops ----------
export async function saveShop(shopDate, items, estimatedTotal) {
  const row = { shop_date: shopDate, items, estimated_total: Math.round(estimatedTotal * 100) / 100 };
  if (!supabase) { const r = { id: `local-${Date.now()}-${memory.shops.length}`, actual_total: null, created_at: new Date().toISOString(), ...row }; memory.shops.unshift(r); return r; }
  const { data, error } = await supabase.from("grocery_shops").insert(row).select().single();
  if (error) throw error;
  return data;
}

export async function getShopHistory(limit = 500) {
  if (!supabase) return memory.shops.slice(0, limit);
  const { data, error } = await supabase
    .from("grocery_shops").select("*").order("shop_date", { ascending: false }).order("created_at", { ascending: false }).limit(limit);
  if (error) throw error;
  return data || [];
}

/** The real till total from the receipt. null clears it, so the estimate counts again. */
export async function setShopActual(id, actual) {
  const value = actual == null ? null : Math.round(Number(actual) * 100) / 100;
  if (value !== null && !(value >= 0)) throw new Error("That isn't a total");
  if (!supabase) { const r = memory.shops.find((x) => x.id === id); if (r) r.actual_total = value; return r; }
  const { data, error } = await supabase.from("grocery_shops").update({ actual_total: value }).eq("id", id).select().single();
  if (error) throw error;
  return data;
}

export async function deleteShop(id) {
  if (!supabase) { memory.shops = memory.shops.filter((x) => x.id !== id); return; }
  const { error } = await supabase.from("grocery_shops").delete().eq("id", id);
  if (error) throw error;
}

// ---------- Pantry (leftover stock between weeks) ----------
export async function getPantry() {
  if (!supabase) return memory.pantry;
  const { data, error } = await supabase.from("pantry").select("*");
  if (error) throw error;
  return data || [];
}

export async function setPantryItem(ingredientId, name, quantity, unit = "g", extra = {}) {
  // A pantry row exists because food was bought. Never create one at zero; a row that is already
  // there may run down to zero ("Ran out"), and keeps the date it was bought.
  const have = supabase ? null : memory.pantry.find((p) => p.ingredient_id === ingredientId);
  if (!(Number(quantity) > 0) && supabase) {
    const cur = await supabase.from("pantry").select("ingredient_id").eq("ingredient_id", ingredientId).maybeSingle();
    if (!cur.data) return null;
  } else if (!(Number(quantity) > 0) && !have) return null;
  const row = { ...(have || {}), ingredient_id: ingredientId, name, quantity, unit, ...extra, updated_at: new Date().toISOString() };
  // If the newer columns (category/low/display) aren't in the database yet, the
  // insert fails wholesale. Retry with just the core fields rather than losing
  // the whole shop.
  if (supabase) {
    const first = await supabase.from("pantry").upsert(row, { onConflict: "user_id,ingredient_id" }).select().maybeSingle();
    if (!first.error) return first.data;
    const bare = { ingredient_id: ingredientId, name, quantity, unit, updated_at: row.updated_at };
    const retry = await supabase.from("pantry").upsert(bare, { onConflict: "user_id,ingredient_id" }).select().maybeSingle();
    if (retry.error) throw retry.error;
    return retry.data;
  }
  memory.pantry = memory.pantry.filter((p) => p.ingredient_id !== ingredientId).concat(row);
  return row;
}

/** Pantry rows -> { ingredientId: quantity } for the grocery generator.
 *  A row he marked "running low" counts as nothing, because that tap means
 *  "don't rely on this, buy more". Only his tap sets that flag — see
 *  consumeIngredients for why cooking must not. */
export async function getLeftovers() {
  const rows = await getPantry();
  return rows.reduce((acc, r) => {
    if (Number(r.quantity) > 0 && !r.low) acc[r.ingredient_id] = Number(r.quantity);
    return acc;
  }, {});
}

/** After a shop, record what was bought so next week nets it off */
export async function stockPantryFromShop(items, deliveredOn = null) {
  const existing = await getPantry();
  // Only food that was actually bought goes in: an item with nothing to buy never makes a row.
  const rows = items.filter((it) => Number(it.buyGrams) > 0).map((it) => {
    const prev = existing.find((p) => p.ingredient_id === it.id);
    return {
      ingredient_id: it.id,
      name: it.name,
      quantity: (Number(prev?.quantity) || 0) + (it.buyGrams || 0),
      unit: "g",
      category: it.longLife ? "cupboard" : "fresh",
      low: false,
      display: it.display,
      ...(deliveredOn ? { purchased_on: deliveredOn } : {}),
      updated_at: new Date().toISOString(),
    };
  });

  if (!rows.length) return [];
  if (!supabase) {
    rows.forEach((r) => {
      memory.pantry = memory.pantry.filter((p) => p.ingredient_id !== r.ingredient_id).concat(r);
    });
    return rows;
  }

  const full = await supabase.from("pantry").upsert(rows, { onConflict: "user_id,ingredient_id" }).select();
  if (!full.error) return full.data;

  // Older schema without category/low/display — write what it can take.
  const bare = rows.map(({ ingredient_id, name, quantity, unit, updated_at }) => ({ ingredient_id, name, quantity, unit, updated_at }));
  const retry = await supabase.from("pantry").upsert(bare, { onConflict: "user_id,ingredient_id" }).select();
  if (retry.error) throw retry.error;
  return retry.data;
}

// "Plenty" needs to actually clear the shopping list, not just nudge quantity
// off zero — 1g still leaves the grocery generator asking for nearly the full
// amount. No single tracked ingredient's realistic weekly need comes close to
// this, so flooring here reliably zeroes out what the list thinks is needed.
const PLENTY_FLOOR = 5000;

export async function markPantry(ingredientId, state) {
  const rows = await getPantry();
  const row = rows.find((p) => p.ingredient_id === ingredientId);
  if (!row) return;
  if (state === "out") await setPantryItem(ingredientId, row.name, 0, row.unit, { low: false, category: row.category, purchased_on: row.purchased_on || new Date().toISOString().slice(0, 10) });
  if (state === "low") await setPantryItem(ingredientId, row.name, row.quantity, row.unit, { low: true, category: row.category });
  if (state === "plenty") await setPantryItem(ingredientId, row.name, Math.max(row.quantity, PLENTY_FLOOR), row.unit, { low: false, category: row.category });
}

/** Delete rows that hold nothing and were never bought (quantity 0, no purchase date). Rows that were
 *  bought and used up keep their place as "Ran out". Returns how many rows went. */
export async function purgeEmptyPantry() {
  if (!supabase) {
    const before = memory.pantry.length;
    memory.pantry = memory.pantry.filter((p) => Number(p.quantity) > 0 || p.purchased_on);
    return before - memory.pantry.length;
  }
  const { data, error } = await supabase.from("pantry").delete().lte("quantity", 0).is("purchased_on", null).select("ingredient_id");
  if (error) throw error;
  return (data || []).length;
}

export async function removePantryItem(ingredientId) {
  if (!supabase) { memory.pantry = memory.pantry.filter((p) => p.ingredient_id !== ingredientId); return; }
  const { error } = await supabase.from("pantry").delete().eq("ingredient_id", ingredientId);
  if (error) throw error;
}

/** Deduct what a cooked meal used. Cupboard staples run down too: they used
 *  to be skipped, so a bag of rigatoni stayed at 500g in the pantry forever
 *  and the list never asked for another one. A part-used pack now carries
 *  into next week at what's genuinely left. */
export async function consumeIngredients(items) {
  const pantry = await getPantry();
  for (const [id, qty] of items) {
    const row = pantry.find((p) => p.ingredient_id === id);
    if (!row) continue;
    const next = Math.max(0, Number(row.quantity) - qty);
    // Deliberately does NOT touch `low`. Cooking produces an accurate remainder,
    // and getLeftovers treats a low row as if it were empty — so auto-flagging
    // here made the 60g of chicken you genuinely have stop counting toward the
    // list, which then asked for a full week's worth as though you had none.
    // `low` stays what it is: something he said, not something we inferred.
    await setPantryItem(id, row.name, next, row.unit, { category: row.category, low: row.low });
  }
}

/** Put back what un-logging a meal means you didn't actually cook. Without this,
 *  ticking a meal, un-ticking it and ticking it again drained the pantry twice
 *  over — logging could only ever subtract. */
export async function restoreIngredients(items) {
  const pantry = await getPantry();
  for (const [id, qty] of items) {
    const row = pantry.find((p) => p.ingredient_id === id);
    if (!row) continue;
    const next = Number(row.quantity) + qty;
    // Same rule in reverse: putting stock back doesn't overrule what he said.
    await setPantryItem(id, row.name, next, row.unit, { category: row.category, low: row.low });
  }
}

// ---------- "I have enough" — items to leave off the shopping list ----------
export async function getHaveEnough() {
  if (!supabase) return memory.haveEnough || [];
  const { data, error } = await supabase.from("have_enough").select("*");
  if (error) throw error;
  return data || [];
}

export async function setHaveEnough(ingredientId, enough) {
  if (!supabase) {
    memory.haveEnough = memory.haveEnough || [];
    memory.haveEnough = enough
      ? [...memory.haveEnough.filter((h) => h.ingredient_id !== ingredientId), { ingredient_id: ingredientId }]
      : memory.haveEnough.filter((h) => h.ingredient_id !== ingredientId);
    return;
  }
  if (enough) {
    const { error } = await supabase.from("have_enough").upsert({ ingredient_id: ingredientId, marked_at: new Date().toISOString() }, { onConflict: "user_id,ingredient_id" });
    if (error) throw error;
  } else {
    const { error } = await supabase.from("have_enough").delete().eq("ingredient_id", ingredientId);
    if (error) throw error;
  }
}

// ---------- Custom shopping-list items ----------
export async function getCustomItems() {
  if (!supabase) return memory.custom;
  const { data, error } = await supabase.from("custom_items").select("*").order("added_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function addCustomItem(name, quantity, recurring = false) {
  const row = { name, quantity, recurring };
  if (!supabase) { memory.custom.unshift({ ...row, id: crypto.randomUUID() }); return row; }
  const { data, error } = await supabase.from("custom_items").insert(row).select().single();
  if (error) throw error;
  return data;
}

export async function deleteCustomItem(id) {
  if (!supabase) { memory.custom = memory.custom.filter((c) => c.id !== id); return; }
  const { error } = await supabase.from("custom_items").delete().eq("id", id);
  if (error) throw error;
}

// ---------- Supplements ----------
export async function getSupplements() {
  if (!supabase) return memory.supplements;
  const { data, error } = await supabase.from("supplements").select("*").eq("active", true);
  if (error) throw error;
  return data || [];
}

export async function updateSupplement(id, fields) {
  if (!supabase) {
    memory.supplements = memory.supplements.map((s) => (s.id === id ? { ...s, ...fields } : s));
    return;
  }
  const { error } = await supabase.from("supplements").update(fields).eq("id", id);
  if (error) throw error;
}

// ---------- Start-of-term staples ----------
export async function getStaples() {
  if (!supabase) return memory.staples;
  const { data, error } = await supabase.from("staples").select("*").order("category");
  if (error) throw error;
  return data || [];
}

export async function toggleStaple(id, bought) {
  if (!supabase) {
    memory.staples = memory.staples.map((s) => (s.id === id ? { ...s, bought } : s));
    return;
  }
  const { error } = await supabase.from("staples").update({ bought }).eq("id", id);
  if (error) throw error;
}

// ---------- Starting a new shop ----------
// How long a pantry row is still good, in days since it was bought. A shelf
// life from Ocado's guarantee or his own estimate (`life`), the fridge life on
// the ingredient, or, for things the list tells him to freeze, four weeks.
// Cupboard items don't expire here.
function shelfDays(id, ing, prod) {
  const fridge = Math.max(prod?.life ?? 0, ing?.storageDays?.fridge ?? 0);
  const frozen = (prod?.freezable || (ing?.storageDays?.freezer ?? 0) >= 90) ? 28 : 0;
  return Math.max(fridge, frozen, 1);
}

/** Bring the pantry up to date when a new shop starts, so the next list is
 *  worked out from what's really in the kitchen. Two things:
 *  - Meals in the plan that just ended count as eaten if there's no log for
 *    them. Stock only ever went down when he ticked a meal, so six weeks of
 *    untouched plans left a fully stocked kitchen on paper and a £15 list.
 *    A meal he logged as eaten was already taken off; one logged as ate out
 *    or skipped wasn't cooked, so its food stays. Not applied to a plan that
 *    ended more than two weeks ago: after that gap nobody knows what was
 *    eaten, so only expiry does the work.
 *  - Fresh food older than its shelf life drops off.
 *  `ing` and `products` are passed in to keep this file free of food data. */
export async function settlePantry({ plan, anchorDate, daysSince, logs, allIngredients, products, dayIso }) {
  const result = { counted: 0, expired: [] };
  if (daysSince == null || daysSince < 1) return result;   // nothing has ended yet

  const planEnded = daysSince - 7;                  // days since the last planned day
  if (plan && planEnded <= 14) {
    const lastDay = Math.min(6, daysSince - 1);     // days strictly before today
    const have = new Set((logs || []).map((l) => `${l.log_date}|${l.slot}`));
    const items = [];
    for (let di = 0; di <= lastDay; di++) {
      const date = dayIso(di);
      for (const m of plan[di]?.meals || []) {
        if ((m.eatOut && !m.home) || m.slot === "Shake") continue;   // a home meal still uses its rice, naan or sweet potato
        if (have.has(`${date}|${m.slot}`)) continue;   // logged: eaten (already counted) or not cooked
        for (const it of m.items || []) items.push(it);
      }
    }
    if (items.length) { await consumeIngredients(items); result.counted = items.length; }
  }

  const rows = await getPantry();
  for (const r of rows) {
    if (r.category === "cupboard") continue;
    const ing = allIngredients.find((x) => x.id === r.ingredient_id);
    if (daysSince > shelfDays(r.ingredient_id, ing, products[r.ingredient_id])) {
      await removePantryItem(r.ingredient_id);
      result.expired.push(r.name);
    }
  }
  return result;
}


// ---------- Home meals (freezer stock) ----------
// The count is the sum of the ledger; see homeStock.js.
export async function getHomeVarieties() {
  if (!supabase) return memory.homeVarieties.filter((v) => !v.archived);
  const { data, error } = await supabase.from("home_varieties").select("*").eq("archived", false).order("sort").order("created_at");
  if (error) throw error;
  return data || [];
}

export async function getHomeLog(limit = 500) {
  if (!supabase) return [...memory.homeLog].sort((a, b) => (b.created_at || "").localeCompare(a.created_at || "")).slice(0, limit);
  const { data, error } = await supabase.from("home_stock_log").select("*").order("created_at", { ascending: false }).limit(limit);
  if (error) throw error;
  return data || [];
}

/** New variety, optionally with a starting count. */
export async function addHomeVariety({ name, kind = "main", count = 0, date }) {
  if (!String(name || "").trim()) throw new Error("Give it a name.");
  const row = newVariety({ name, kind });
  let v;
  if (!supabase) {
    v = { ...row, id: crypto.randomUUID(), created_at: new Date().toISOString() };
    memory.homeVarieties.push(v);
  } else {
    const { data, error } = await supabase.from("home_varieties").insert({ ...row, sort: Date.now() % 1e9 }).select().single();
    if (error) throw error;
    v = data;
  }
  if (count > 0) await adjustHomeStock({ variety: v, delta: Math.round(count), reason: "start", date });
  return v;
}

export async function updateHomeVariety(id, fields) {
  const allowed = ["name", "kind", "kcal", "protein", "carbs", "fat", "verified", "archived"];
  const patch = Object.fromEntries(Object.entries(fields).filter(([k]) => allowed.includes(k)));
  if (!supabase) {
    memory.homeVarieties = memory.homeVarieties.map((v) => (v.id === id ? { ...v, ...patch } : v));
    return;
  }
  const { error } = await supabase.from("home_varieties").update(patch).eq("id", id);
  if (error) throw error;
}

/** "Delete": hidden from the screen, history kept. */
export async function archiveHomeVariety(id) {
  if (!supabase) { memory.homeVarieties = memory.homeVarieties.map((v) => (v.id === id ? { ...v, archived: true } : v)); return; }
  const { error } = await supabase.from("home_varieties").update({ archived: true }).eq("id", id);
  if (error) throw error;
}

/** One ledger row. Refuses to take a variety below zero. */
export async function adjustHomeStock({ variety, delta, reason, note = null, date = iso(new Date()), slot = null }) {
  const ledger = await getHomeLog(5000);
  checkAdjust(countsOf(ledger), variety.id, delta);
  const row = { variety_id: variety.id, variety_name: variety.name, delta, reason, log_date: date, slot, note };
  if (!supabase) {
    const r = { ...row, id: crypto.randomUUID(), created_at: new Date().toISOString() };
    memory.homeLog.push(r);
    return r;
  }
  const { data, error } = await supabase.from("home_stock_log").insert(row).select().single();
  if (error) throw error;
  return data;
}

export async function deleteHomeLogEntry(id) {
  if (!supabase) { memory.homeLog = memory.homeLog.filter((e) => e.id !== id); return; }
  const { error } = await supabase.from("home_stock_log").delete().eq("id", id);
  if (error) throw error;
}

/** A planned home meal logged as eaten. Same date and slot twice does nothing. */
export async function recordHomeMeal({ date, slot, packets }) {
  const ledger = await getHomeLog(5000);
  if (alreadyEaten(ledger, date, slot)) return [];
  const rows = eatenEntries({ date, slot, packets });
  const out = [];
  for (const r of rows) out.push(await adjustHomeStock({ variety: { id: r.variety_id, name: r.variety_name }, delta: r.delta, reason: "eaten", date, slot }));
  return out;
}

/** Logging a home meal as eaten, undone: puts its packets back. */
export async function unrecordHomeMeal({ date, slot }) {
  const ledger = await getHomeLog(5000);
  const mine = ledger.filter((e) => e.reason === "eaten" && e.log_date === date && e.slot === slot);
  for (const e of mine) await deleteHomeLogEntry(e.id);
  return mine.length;
}
