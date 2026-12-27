import React, { useState, useEffect, useRef, useCallback } from "react";
import { analyseDay, targetsFor, GOALS } from "./lib/macroEngine.js";
import { generateWeek, templates, interpretRules, excludeDisliked, trimToBudget, weekCost, rebalanceAfterSwap, setMealOnDay, appliedRules, fitsDay, parseOut } from "./lib/mealPlanner.js";
import { buildGroceryList } from "./lib/groceryListGenerator.js";
import { allIngredients, kitchenAmount, macrosFor, products } from "./lib/foodDatabase.js";
import { catalogue } from "./lib/catalogue.js";
import { recipes, HOB } from "./lib/recipes.js";
import HomeStock, { HomeFoodSheet, Stepper } from "./components/HomeStock.jsx";
import { packetMacros, homeLabel, packetsToNote, packetsFromNote, summarise as summariseHome, DEFAULT_WINDOW as HOME_WINDOW } from "./lib/homeStock.js";
import { askAssistant } from "./lib/assistant.js";
import * as store from "./lib/store.js";
import { DAY_NAMES, DAY_NAMES_LONG, iso, weekStartFor, dateForDay, weekLabel,
         todayIndex, dayOffsetToday, daysFrom, resolveAnchor } from "./lib/weeks.js";
import { shopView } from "./lib/shopView.js";

const t = {
  bg: "#0D1117", panel: "#151B24", card: "#1B222D", cardHi: "#232C3A",
  line: "#2C3644", text: "#F0F3F7", soft: "#8D96A6", dim: "#5F6879",
  teal: "#4DD4B8", amber: "#F5A962", peri: "#7C9CFF", coral: "#FF7A7A", violet: "#B98CFF",
};
const AISLE = { produce: "Fruit & veg", meat: "Meat & fish", chilled: "Chilled", bakery: "Bakery", frozen: "Frozen", cupboard: "Cupboard" };
// The AI chat is parked behind a flag, off by default. To bring it back, set
// VITE_AI_ENABLED=true (Vercel env or .env) and redeploy. Nothing is deleted.
const AI_ON = import.meta.env.VITE_AI_ENABLED === "true";
const TABS = [
  { id: "groceries", label: "Shop", icon: "🛒" },
  { id: "pantry", label: "Pantry", icon: "🥫" },
  { id: "plan", label: "Plan", icon: "📅" },
  { id: "home", label: "Home", icon: "🍛" },
  ...(AI_ON ? [{ id: "ai", label: "AI", icon: "✦" }] : []),
  { id: "settings", label: "Goals", icon: "🎯" },
];

// A log row holds a REAL estimate once it has macros on it — that only happens
// when the AI worked them out from what he actually ate. The planned meal's
// numbers must never quietly replace those, so both meal-card buttons check
// this before writing. See mark() and confirmAteOut().
// The one place targets come from: stats and goal, then any numbers he pinned.
const calculateTargets = (p) => targetsFor(p, store.prefFrom(p, "target_override", {}));

const hasEstimate = (log) => log?.status === "ate_out" && Number(log?.kcal) > 0;

/* ---------------- shared bits ---------------- */
const Btn = ({ children, onClick, kind = "ghost", size = "md", style = {}, ...p }) => {
  const base = { border: "none", borderRadius: 12, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", whiteSpace: "nowrap" };
  const kinds = {
    primary: { background: t.peri, color: t.bg },
    good: { background: t.teal, color: t.bg },
    ghost: { background: "transparent", color: t.soft, border: `1px solid ${t.line}` },
    solid: { background: t.cardHi, color: t.text, border: `1px solid ${t.line}` },
    danger: { background: "transparent", color: t.coral, border: `1px solid rgba(255,122,122,.4)` },
  };
  const sizes = { sm: { padding: "7px 12px", fontSize: 13 }, md: { padding: "11px 16px", fontSize: 14.5 }, lg: { padding: "15px 20px", fontSize: 16 } };
  return <button onClick={onClick} style={{ ...base, ...kinds[kind], ...sizes[size], ...style }} {...p}>{children}</button>;
};

function MacroBar({ label, value, target, unit, color }) {
  const pct = Math.min(100, (value / target) * 100);
  return (
    <div style={{ flex: "1 1 140px", minWidth: 120 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 5 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>{label}</span>
        <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 12, color: value > target * 1.08 ? t.amber : t.soft }}>
          {Math.round(value)}<span style={{ color: t.dim }}>/{target}{unit}</span>
        </span>
      </div>
      <div style={{ height: 7, background: t.line, borderRadius: 4, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${pct}%`, background: color, borderRadius: 4, transition: "width .4s" }} />
      </div>
    </div>
  );
}

/* ---------------- recipe page ---------------- */
/** A hob setting inside a recipe step. Tapping it opens a small editor;
 *  saving stores the corrected number for that technique everywhere. */
function HobSetting({ k, hob, onHob }) {
  const def = HOB[k];
  const level = hob[k] ?? def.level;
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(level);
  const changed = hob[k] !== undefined && hob[k] !== def.level;
  return (
    <span style={{ display: "inline" }}>
      <button onClick={() => { setV(level); setOpen(!open); }}
        style={{ display: "inline", border: `1px solid ${changed ? t.teal : t.amber}`, background: changed ? "rgba(77,212,184,.12)" : "rgba(245,169,98,.12)", color: changed ? t.teal : t.amber, borderRadius: 7, padding: "0 6px", fontSize: 14.5, fontWeight: 700, fontFamily: "'JetBrains Mono',monospace" }}>
        {level}/9
      </button>
      {open && (
        <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", background: t.card, border: `1px solid ${t.line}`, borderRadius: 12, padding: "10px 12px", margin: "8px 0" }}>
          <span style={{ fontSize: 13, color: t.soft, flexBasis: "100%" }}>{def.label}. My starting guess was {def.level}/9.</span>
          <Btn size="sm" kind="solid" onClick={() => setV(Math.max(1, v - 1))}>−</Btn>
          <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 17, fontWeight: 700, minWidth: 34, textAlign: "center" }}>{v}/9</span>
          <Btn size="sm" kind="solid" onClick={() => setV(Math.min(9, v + 1))}>+</Btn>
          <Btn size="sm" kind="primary" onClick={() => { onHob(k, v); setOpen(false); }}>Use {v} from now on</Btn>
          {changed && <Btn size="sm" kind="ghost" onClick={() => { onHob(k, null); setOpen(false); }}>Reset</Btn>}
        </span>
      )}
    </span>
  );
}

/** A recipe step with its {hob} markers turned into settings. */
function Step({ text, hob, onHob }) {
  const parts = text.split(/\{(\w+)\}/);
  return parts.map((p, i) => (i % 2 && HOB[p] ? <HobSetting key={i} k={p} hob={hob} onHob={onHob} /> : <React.Fragment key={i}>{p}</React.Fragment>));
}

function RecipePage({ meal, onBack, hob = {}, onHob = () => {} }) {
  const r = recipes[meal.id];
  const usesHob = (r?.steps || []).some((s) => /\{\w+\}/.test(s));
  const mac = analyseDay([meal], allIngredients);
  return (
    <div style={{ position: "fixed", inset: 0, background: t.bg, zIndex: 200, overflowY: "auto", WebkitOverflowScrolling: "touch" }}>
      <div style={{ position: "sticky", top: 0, background: t.bg, borderBottom: `1px solid ${t.line}`, padding: "14px 18px", paddingTop: "calc(env(safe-area-inset-top) + 14px)", display: "flex", alignItems: "center", gap: 12, zIndex: 2 }}>
        <Btn onClick={onBack} kind="solid" size="sm" style={{ borderRadius: 10 }}>← Back</Btn>
        <span style={{ fontSize: 13, color: t.soft, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".06em" }}>{meal.slot}</span>
      </div>

      <div style={{ padding: "22px 18px 60px", paddingBottom: "calc(env(safe-area-inset-bottom) + 60px)", maxWidth: 780, margin: "0 auto" }}>
        <h1 style={{ fontSize: 27, fontWeight: 700, letterSpacing: "-.02em", margin: "0 0 6px", lineHeight: 1.2 }}>{meal.name}</h1>
        <div style={{ fontSize: 14, color: t.soft, marginBottom: 18 }}>{meal.time} minutes</div>
        {r?.blurb && <p style={{ fontSize: 16, lineHeight: 1.6, margin: "0 0 22px" }}>{r.blurb}</p>}

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 26 }}>
          {[["kcal", mac.kcal, ""], ["protein", mac.protein, "g"], ["carbs", mac.carbs, "g"], ["fat", mac.fat, "g"]].map(([k, v, u]) => (
            <div key={k} style={{ flex: "1 1 70px", background: t.card, border: `1px solid ${t.line}`, borderRadius: 12, padding: "12px 14px", textAlign: "center" }}>
              <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 18, fontWeight: 600 }}>{v}{u}</div>
              <div style={{ fontSize: 10.5, color: t.soft, textTransform: "uppercase", letterSpacing: ".05em" }}>{k}</div>
            </div>
          ))}
        </div>

        <h2 style={{ fontSize: 12, fontWeight: 700, color: t.soft, textTransform: "uppercase", letterSpacing: ".09em", margin: "0 0 12px" }}>What you need</h2>
        <div style={{ background: t.card, border: `1px solid ${t.line}`, borderRadius: 14, padding: "4px 16px", marginBottom: 30 }}>
          {(meal.items || []).map(([id, qty], i) => {
            const ing = allIngredients.find((x) => x.id === id);
            if (!ing) return null;
            const mm = macrosFor(id, qty);
            return (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, padding: "13px 0", borderBottom: i < meal.items.length - 1 ? `1px solid ${t.line}` : "none" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15.5, fontWeight: 600 }}>{kitchenAmount(id, qty)}</div>
                  <div style={{ fontSize: 13, color: t.soft, marginTop: 1 }}>{ing.name}</div>
                </div>
                <div style={{ textAlign: "right", flexShrink: 0, fontFamily: "'JetBrains Mono',monospace" }}>
                  <div style={{ fontSize: 13 }}>{mm.kcal} kcal</div>
                  <div style={{ fontSize: 12, color: t.coral }}>{mm.protein}g</div>
                </div>
              </div>
            );
          })}
        </div>

        {r?.steps && (
          <>
            <h2 style={{ fontSize: 12, fontWeight: 700, color: t.soft, textTransform: "uppercase", letterSpacing: ".09em", margin: "0 0 14px" }}>Method</h2>
            {usesHob && (
              <div style={{ fontSize: 13, color: t.soft, lineHeight: 1.5, margin: "-4px 0 16px" }}>
                Hob numbers are for a 1–9 induction hob. They're my estimates, not tested on yours, so treat them as a starting point. If one's too hot or too gentle, tap it and change it; the new number is used in every recipe with that step.
              </div>
            )}
            <div style={{ marginBottom: 26 }}>
              {r.steps.map((s, i) => (
                <div key={i} style={{ display: "flex", gap: 14, marginBottom: 16 }}>
                  <div style={{ flexShrink: 0, width: 28, height: 28, borderRadius: 9, background: t.cardHi, color: t.peri, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, fontFamily: "'JetBrains Mono',monospace" }}>{i + 1}</div>
                  <div style={{ fontSize: 15.5, lineHeight: 1.62, paddingTop: 3 }}><Step text={s} hob={hob} onHob={onHob} /></div>
                </div>
              ))}
            </div>
          </>
        )}

        {r?.tip && (
          <div style={{ background: "rgba(245,169,98,.09)", border: "1px solid rgba(245,169,98,.3)", borderRadius: 14, padding: "16px 18px" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: t.amber, textTransform: "uppercase", letterSpacing: ".06em", marginBottom: 6 }}>Worth knowing</div>
            <div style={{ fontSize: 15, lineHeight: 1.6 }}>{r.tip}</div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- meal card ---------------- */
function MealCard({ meal, log, onOpen, onMark, onReplace, onHome, readOnly, missing = [] }) {
  if (meal.eatOut) {
    // Left open on purpose: nothing was bought for it. Logging what he had
    // is the useful thing here, or putting a meal back if plans change.
    const logged = log?.status === "ate_out";
    return (
      <div style={{ background: "transparent", border: `1px dashed ${t.line}`, borderRadius: 16, padding: "14px 16px 12px" }}>
        <div style={{ fontSize: 10.5, fontWeight: 700, color: t.soft, textTransform: "uppercase", letterSpacing: ".07em", marginBottom: 3 }}>{meal.slot}</div>
        <div style={{ fontSize: 16.5, fontWeight: 600, color: logged ? t.text : t.soft }}>{logged && log?.meal_name ? log.meal_name : "Eating out"}</div>
        <div style={{ fontSize: 12.5, color: t.dim, marginTop: 4 }}>
          {logged ? `${Math.round(log?.kcal || 0)} kcal · ${Math.round(log?.protein || 0)}g protein` : "Nothing bought for this one. Log what you had when you're back."}
        </div>
        {!readOnly && (
          <div style={{ display: "flex", gap: 6, marginTop: 11 }}>
            <Btn size="sm" kind="solid" style={{ flex: 1, padding: "8px 6px", color: t.amber }} onClick={() => onMark(meal, "ate_out")}>{logged ? "Edit" : "Log what I had"}</Btn>
            {onReplace && <Btn size="sm" kind="solid" style={{ flex: 1, padding: "8px 6px", color: t.violet }} onClick={() => onReplace(meal)}>Cook instead</Btn>}
            {onHome && <Btn size="sm" kind="solid" style={{ flex: 1, padding: "8px 6px", color: t.teal }} onClick={() => onHome(meal)}>Home food</Btn>}
          </div>
        )}
      </div>
    );
  }
  const done = log?.status === "eaten", ateOutNow = log?.status === "ate_out", home = log?.status === "swapped";
  const out = ateOutNow || home;   // the log holds what was really eaten, not the plan
  const kcal = Math.round(out ? (log?.kcal || 0) : meal.kcal);
  const protein = Math.round(out ? (log?.protein || 0) : meal.protein);
  return (
    <div style={{ background: t.card, border: `1px solid ${done ? "rgba(77,212,184,.35)" : missing.length ? "rgba(255,122,122,.35)" : t.line}`, borderRadius: 16, display: "flex", alignItems: "flex-start", gap: 2, opacity: log?.status === "skipped" ? .5 : 1, padding: "14px 14px 12px" }}>
      <button onClick={() => !readOnly && onMark(meal, done ? null : "eaten")}
        style={{ background: "none", border: "none", padding: "2px 10px 0 0", flexShrink: 0 }}>
        <div style={{ width: 26, height: 26, borderRadius: 8, border: `2px solid ${done ? t.teal : t.line}`, background: done ? t.teal : "transparent", color: t.bg, fontSize: 15, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>{done ? "✓" : ""}</div>
      </button>

      <div style={{ flex: 1, minWidth: 0 }}>
        {/* Slot and time only. Four things on one line can't be made to fit a
            360px phone deterministically, and "usually fits" means it wraps
            badly some of the time. */}
        <div style={{ fontSize: 10.5, fontWeight: 700, color: t.soft, textTransform: "uppercase", letterSpacing: ".07em", marginBottom: 3 }}>
          {meal.slot}{meal.time ? ` · ${meal.time} min` : ""}
        </div>

        <div onClick={() => onOpen(meal)} style={{ fontSize: 16.5, fontWeight: 600, lineHeight: 1.25, cursor: "pointer" }}>
          {out && log?.meal_name ? log.meal_name : meal.name}
        </div>

        {/* Macros get their own line so they never wrap, and keep the weighting
            that makes them read as the numbers that matter. */}
        <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", marginTop: 4 }}>
          <span style={{ fontSize: 12.5, color: t.text, fontWeight: 600, fontFamily: "'JetBrains Mono',monospace" }}>
            {kcal} kcal · {protein}g protein
          </span>
          {ateOutNow && <span style={{ fontSize: 11.5, color: t.amber, fontWeight: 600 }}>ate out</span>}
          {home && <span style={{ fontSize: 11, color: t.teal, fontWeight: 700, border: `1px solid rgba(77,212,184,.4)`, borderRadius: 100, padding: "1px 8px" }}>home</span>}
          {missing.length > 0 && !out && (
            <span style={{ fontSize: 11.5, color: t.coral, fontWeight: 600 }}>out of {missing.join(" & ").toLowerCase()}</span>
          )}
        </div>

        {!readOnly && (
          <div style={{ display: "flex", gap: 6, marginTop: 11 }}>
            {!out && <Btn size="sm" kind="solid" style={{ flex: 1, padding: "8px 6px" }} onClick={() => onOpen(meal)}>Recipe</Btn>}
            {!out && onReplace && <Btn size="sm" kind="solid" style={{ flex: 1, padding: "8px 6px", color: t.violet }} onClick={() => onReplace(meal)}>Replace</Btn>}
            {/* Was a fixed-width vertical strip down the side of every card,
                stealing ~44px from the content and squeezing itself. */}
            <Btn size="sm" kind="solid" style={{ flex: 1, padding: "8px 6px", color: out ? t.amber : t.soft, background: out ? "rgba(245,169,98,.15)" : t.cardHi }}
              onClick={() => onMark(meal, ateOutNow && !hasEstimate(log) ? null : "ate_out")}>
              {ateOutNow ? "Edit" : "Ate out"}
            </Btn>
            {onHome && !ateOutNow && <Btn size="sm" kind="solid" style={{ flex: 1, padding: "8px 6px", color: t.teal }} onClick={() => onHome(meal)}>{home ? "Change" : "Home food"}</Btn>}
            {!ateOutNow && !home && !done && <Btn size="sm" kind="solid" style={{ flex: "0 0 auto", padding: "8px 10px", color: t.dim }} onClick={() => onMark(meal, log?.status === "skipped" ? null : "skipped")}>{log?.status === "skipped" ? "Unskip" : "Skip"}</Btn>}
            {(ateOutNow || home) && <Btn size="sm" kind="solid" style={{ flex: "0 0 auto", padding: "8px 10px", color: t.dim }} onClick={() => onMark(meal, null)}>Clear</Btn>}
          </div>
        )}
      </div>
    </div>
  );
}

/* ================= APP ================= */
function App({ session }) {
  const [tab, setTab] = useState("plan");
  const [profile, setProfile] = useState(store.DEFAULT_PROFILE);
  const [targets, setTargets] = useState(() => calculateTargets(store.DEFAULT_PROFILE));
  const [weekOffset, setWeekOffset] = useState(0);
  const [shopOffset, setShopOffset] = useState(0);
  const [dayIdx, setDayIdx] = useState(0);
  const [weeks, setWeeks] = useState({});          // { "2026-08-24": plan }
  const [grocery, setGrocery] = useState(null);
  const [logs, setLogs] = useState({});
  const [pantry, setPantry] = useState([]);
  const [rules, setRules] = useState([]);
  const [haveEnough, setHaveEnough] = useState([]);
  const [checked, setChecked] = useState({});
  const [custom, setCustom] = useState([]);
  const [openMeal, setOpenMeal] = useState(null);
  const [guide, setGuide] = useState({});
  const [chat, setChat] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  // The assistant has its own flag. Sharing `busy` meant a slow or dead
  // assistant greyed out plan generation and the Shop tab until it gave up.
  const [thinking, setThinking] = useState(false);
  const [toast, setToast] = useState(null);
  const [confirmNew, setConfirmNew] = useState(false);
  const [ateOut, setAteOut] = useState(null);
  const [ateOutText, setAteOutText] = useState("");
  const [overwrite, setOverwrite] = useState(null);
  const [home, setHome] = useState({ varieties: [], ledger: [], loaded: false, needsSetup: false });
  const [homeSheet, setHomeSheet] = useState(null);   // { meal, date, mode } picking packets from a plan card
  const [manualSheet, setManualSheet] = useState(null); // { date } log something else
  const [ateOutNum, setAteOutNum] = useState({ kcal: "", protein: "" });
  const [undoStack, setUndoStack] = useState([]);   // most recent undoable action first
  const undoRef = useRef([]);                      // same list, readable synchronously
  const [undoIdx, setUndoIdx] = useState(0);       // which change the arrows are parked on
  const [pantryCheck, setPantryCheck] = useState(null);
  const [shopped, setShopped] = useState([]);      // week_starts already shopped for
  const [booted, setBooted] = useState(false);
  const [bootError, setBootError] = useState(null);
  const [shopCheckOff, setShopCheckOff] = useState(false);
  const [confirmToday, setConfirmToday] = useState(false);
  const startingShop = useRef(false);
  const [confirmShop, setConfirmShop] = useState(null);
  const chatEnd = useRef(null);
  const pendingLog = useRef(null);   // where an AI macro estimate must land
  const autoPlanned = useRef(new Set());  // weeks already auto-generated this session
  const shopping = useRef(false);        // guards a double-tap stocking twice
  const lastSettings = useRef(null);

  // The week starts on the day he last shopped. Before the first shop that's the
  // date he expects to shop; failing that, today, so there is always a week to
  // show. One value, resolved here, and every week calculation takes it.
  const anchor = resolveAnchor({
    lastShopDate: shopped[0]?.week_start,
  });
  const DAYS = daysFrom(anchor);              // e.g. a Tuesday shop -> Tue…Mon
  const eatOut = store.prefFrom(profile, "eat_out", store.DEFAULT_EAT_OUT);
  const pins = store.prefFrom(profile, "target_override", {});
  const autoTargets = targetsFor(profile, {});
  const hob = store.prefFrom(profile, "hob_overrides", {});
  const DAY_ORDER_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const sinceShop = dayOffsetToday(anchor);   // <0 not started, 0-6 in plan, >6 overdue
  const preFirstShop = booted && shopped.length === 0;
  // Past the end of the plan he bought. The cycle advances when he shops, never
  // because time passed, so rather than rolling him into a week nothing was
  // bought for, those days show as unplanned and he's offered a way forward.
  const overdue = booted && !preFirstShop && sinceShop > 6;

  // "This week" is wrong for a week that hasn't started: before the first shop
  // the anchor is a date in the future, so offset 0 is his FIRST week, not this
  // one, and the labels say so.
  const labelFor = (offset) => {
    if (!preFirstShop) return weekLabel(offset, anchor);
    if (offset === 0) return "Your first week";
    if (offset === 1) return "The week after";
    return weekLabel(offset, anchor);
  };

  const wsKey = weekStartFor(weekOffset, anchor);
  const plan = weeks[wsKey] || null;
  const day = plan?.[dayIdx] || null;

  // The shop tracks its own week. It used to read whatever week the Plan
  // calendar happened to be showing, so scrolling back to today silently
  // swapped next week's list — the one you just generated — for the week
  // you'd already shopped.
  const shopKey = weekStartFor(shopOffset, anchor);
  const shopPlan = weeks[shopKey] || null;
  const shopRow = (offset) => shopped.find((r) => r.week_start === weekStartFor(offset, anchor)) || null;
  // A week started with "I'm shopping today" is the live week but isn't bought
  // until "Groceries done" stamps it.
  const isShopped = (offset) => Boolean(shopRow(offset)?.shopped_at);

  // Everything the Shop tab shows and allows comes out of one pure function, so
  // the cursor and the clock can't quietly get mixed up in a JSX ternary.
  // weekStartFor(0, anchor) is the ONLY place the real week enters this decision.
  const view = shopView({
    weekStart: shopKey,
    realWeekStart: weekStartFor(0, anchor),
    label: labelFor(shopOffset),
    hasPlan: Boolean(shopPlan),
    bought: isShopped(shopOffset),
    boughtOn: shopRow(shopOffset)?.shopped_at?.slice(0, 10) || null,
    itemCount: grocery?.items.length || 0,
  });
  // Ingredients the pantry says are gone. Something never bought has no pantry
  // row at all — that's unknown, not out, so it is deliberately not flagged.
  const outOfStock = new Set(
    pantry.filter((p) => p.category !== "cupboard" && Number(p.quantity) <= 0).map((p) => p.ingredient_id)
  );
  /** Ingredients a meal needs that the kitchen has run out of. Only meaningful
   *  for days still to come in a week already shopped for — that plan assumed
   *  the food was there, and now it isn't. */
  const missingFor = (meal, offset, dIdx) => {
    if (offset !== 0 || dIdx < todayIndex(anchor) || !isShopped(0)) return [];
    return (meal.items || [])
      .filter(([id]) => id !== "whey" && outOfStock.has(id))
      .map(([id]) => allIngredients.find((x) => x.id === id)?.name || id);
  };
  // The draft is the first week that hasn't been bought for. Settings changes
  // regenerate this one and never a week whose food is already in the kitchen.
  const draftOffset = isShopped(0) ? 1 : 0;

  useEffect(() => { boot(); }, []);
  // dayIdx starts at 0 because the anchor isn't known until the profile and shop
  // history load; snap to the real day once it is, and only while viewing now.
  useEffect(() => {
    if (booted && weekOffset === 0 && sinceShop >= 0 && sinceShop <= 6) setDayIdx(sinceShop);
    /* eslint-disable-next-line */
  }, [booted, anchor]);
  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: "smooth" }); }, [chat, thinking]);

  // Shop day. Keyed off the real device date — not dayIdx, which follows
  // whatever day you happen to be looking at in the calendar — and remembered
  // per date so it asks once on the Sunday, not every time the app opens.
  useEffect(() => {
    // Nothing to check against an empty kitchen.
    if (preFirstShop || !booted) return;
    const now = new Date();
    if (now.getDay() !== 0) return;
    const today = iso(now);
    try { if (localStorage.getItem("hv_pantry_check") === today) return; } catch { return; }
    setPantryCheck(today);
  }, [booted, preFirstShop]);

  // He shops on Sunday. If it's Tuesday and this week still reads as unbought,
  // either he hasn't been yet or he went and forgot to tap "Groceries done" —
  // and in that second case the pantry is stale, so every list netted against it
  // is wrong and nothing currently notices.
  const staleShop = booted && !preFirstShop && !shopCheckOff && todayIndex(anchor) >= 2
    && Boolean(weeks[weekStartFor(0, anchor)]) && !isShopped(0);

  useEffect(() => {
    try { setShopCheckOff(localStorage.getItem("hv_shop_check") === weekStartFor(0, anchor)); } catch {}
  }, [booted]);

  function dismissShopCheck() {
    try { localStorage.setItem("hv_shop_check", weekStartFor(0, anchor)); } catch {}
    setShopCheckOff(true);
  }

  function dismissPantryCheck(goToPantry) {
    try { localStorage.setItem("hv_pantry_check", pantryCheck); } catch {}
    setPantryCheck(null);
    if (goToPantry) setTab("pantry");
  }

  /** "Logged" and "log cleared" said nothing about what changed. Every entry in
   *  Changes names the day, the slot and the outcome so it reads as a sentence. */
  const dayName = (offset, dIdx) => dateForDay(offset, dIdx, anchor).toLocaleDateString("en-GB", { weekday: "long" });
  const slotOf = (meal) => meal.slot.toLowerCase();

  /** Hand the chat an editable starting line rather than firing a swap blind. */
  function replaceMeal(meal) {
    setInput(`Replace ${meal.name} on ${DAYS[dayIdx]} with: `);
    setTab("ai");
  }

  async function boot() {
    setBootError(null);
    try {
      // Profile and shop history first, because together they decide which
      // dates "this week" covers. This used to read the week before the shop
      // history had loaded, so it looked under today's date, found nothing,
      // and generated and saved a fresh plan on almost every launch.
      const [p, done] = await Promise.all([store.getProfile(), store.getShoppedWeeks()]);
      const a = resolveAnchor({ lastShopDate: done[0]?.week_start });
      const curKey = weekStartFor(0, a), prevKey = weekStartFor(-1, a);
      const [cur, prev] = await Promise.all([store.getWeek(curKey), store.getWeek(prevKey)]);
      setProfile(p); setTargets(calculateTargets(p));
      setShopped(done);
      setWeeks((w) => ({ ...w, ...(cur?.plan ? { [curKey]: cur.plan } : {}), ...(prev?.plan ? { [prevKey]: prev.plan } : {}) }));
      // Open on the shop you still owe. Once this week is bought, that's next week.
      setShopOffset(done.some((r) => r.week_start === curKey && r.shopped_at) ? 1 : 0);
      await Promise.all([loadPantry(), loadRules(), loadLogs(a), loadExtras(), loadHome()]);
      // A missing plan for the week is built after this, by ensureShopPlan,
      // which runs once the dates above are in state.
      setBooted(true);
    } catch (e) {
      // A failed load used to fall through to generating and saving a plan
      // from the default profile. Now it says so and offers a retry, and
      // nothing is written.
      console.error(e);
      setBootError(e?.message || "Couldn't load your plan.");
      return;
    }
    // Rows written before there were accounts have no owner. Claim them once
    // so nothing has to be migrated by hand. Not on the launch path.
    // Once per device is plenty: it was eight writes on every launch.
    const adopted = `hv-adopted-${session?.user?.id}`;
    let done = false; try { done = localStorage.getItem(adopted) === "1"; } catch {}
    if (session?.user?.id && !done) store.adoptOrphanRows(session.user.id).then(() => { try { localStorage.setItem(adopted, "1"); } catch {} }).catch(() => {});
  }

  const loadHome = async () => {
    try {
      const [v, l] = await Promise.all([store.getHomeVarieties(), store.getHomeLog(2000)]);
      setHome({ varieties: v, ledger: l, loaded: true, needsSetup: false });
    } catch (e) {
      // Tables come from docs/v2/home_meals.sql. Until that is run it is a setup step, not a fault.
      const setup = /home_varieties|home_stock_log|42P01|schema cache/i.test(`${e?.code} ${e?.message}`);
      setHome((h) => ({ ...h, loaded: true, needsSetup: setup }));
    }
  };
  const loadPantry = async () => { try { setPantry(await store.getPantry()); } catch {} };
  const loadShopped = async () => { try { setShopped(await store.getShoppedWeeks()); } catch {} };
  const loadRules = async () => { try { setRules(await store.getRules()); } catch {} };
  const loadExtras = async () => {
    try { setCustom(await store.getCustomItems()); } catch {}
    try { setHaveEnough((await store.getHaveEnough()).map((h) => h.ingredient_id)); } catch {}
  };
  async function loadLogs(a = anchor) {
    try {
      const rows = await store.getLogsForRange(iso(dateForDay(-1, 0, a)), iso(dateForDay(1, 6, a)));
      const m = {}; rows.forEach((r) => { m[`${r.log_date}|${r.slot}`] = r; });
      setLogs(m);
    } catch {}
  }

  const flash = useCallback((msg, undo) => {
    setToast({ msg, undo: Boolean(undo) });
    // A toast is easy to miss with a phone in one hand and a trolley in the
    // other, so undoable actions stack up and stay reachable on Shop and Pantry.
    // A stack rather than one slot: doing two things in a row used to make the
    // first unreachable, and plan swaps need to be undoable too.
    if (undo) {
      undoRef.current = [{ msg, fn: undo }, ...undoRef.current].slice(0, 5);
      setUndoStack(undoRef.current);
      setUndoIdx(0);   // a new change always lands as the newest

    }
    setTimeout(() => setToast((cur) => (cur?.msg === msg ? null : cur)), undo ? 9000 : 2600);
  }, []);

  /** Rewind to the selected change: undo everything from the newest back to and
   *  including it, newest first. Deliberately not a cherry-pick — each undo
   *  entry restores a snapshot, so applying an old one while newer changes stand
   *  would write stale data over them, which is the exact clobbering this app
   *  has been cleared of. Stepping back picks how far to rewind, not what to skip. */
  const rewind = useCallback(async (upto) => {
    setToast(null);
    const entries = undoRef.current.slice(0, upto + 1);
    undoRef.current = undoRef.current.slice(upto + 1);
    setUndoStack(undoRef.current);
    setUndoIdx(0);
    for (const e of entries) { try { await e.fn(); } catch {} }
  }, []);
  const runUndo = useCallback(() => rewind(0), [rewind]);

  async function refreshGrocery(p, he = haveEnough) {
    if (!p) return setGrocery(null);
    let left = {};
    try { left = await store.getLeftovers(); } catch {}
    setGrocery(buildGroceryList(p, left, he));
  }

  useEffect(() => { refreshGrocery(shopPlan); /* eslint-disable-next-line */ }, [shopPlan, haveEnough, pantry]);
  // Sunday fallback: if the week being shopped for has no plan — the app wasn't
  // opened all week, say — load it, and build one on the spot if there is none,
  // rather than leaving the Shop tab empty.
  async function ensureShopPlan(offset) {
    const key = weekStartFor(offset, anchor);
    if (weeks[key]) return;
    const stored = await store.getWeek(key).catch(() => null);
    if (stored?.plan) { setWeeks((w) => ({ ...w, [key]: stored.plan })); return; }
    // Only the draft builds itself. Generating for any week he merely browsed to
    // would cost half a second a tap and would invent history for past weeks —
    // everywhere else offers a Generate button instead.
    if (offset !== draftOffset || autoPlanned.current.has(key)) return;
    autoPlanned.current.add(key);
    await makePlan(offset);
  }
  useEffect(() => { if (booted) ensureShopPlan(shopOffset); /* eslint-disable-next-line */ }, [booted, shopOffset, draftOffset]);

  // Standing rules, dislikes and the budget only affect food not yet bought, so
  // a change rebuilds the draft alone. Debounced, because tapping through
  // settings would otherwise fire a full regeneration on every keystroke.
  // Cravings are left out of the signature: generation consumes them, so
  // including them would make each regeneration trigger the next.
  const settingsSig = JSON.stringify([
    rules.filter((r) => r.kind === "standing").map((r) => r.text).sort(),
    [...(profile.dislikes || [])].sort(),
    profile.budget_cap,
    [...store.prefFrom(profile, "eat_out", store.DEFAULT_EAT_OUT)].sort(),
    // The targets themselves: a new goal or weight changes what a plan has to
    // hit, so the draft is rebuilt rather than left on the old numbers.
    profile.goal, profile.weight_kg, profile.training_days, store.prefFrom(profile, "target_override", {}),
  ]);
  useEffect(() => {
    if (!booted) return;
    if (lastSettings.current === null) { lastSettings.current = settingsSig; return; }
    if (lastSettings.current === settingsSig) return;
    lastSettings.current = settingsSig;
    const t = setTimeout(() => {
      const key = weekStartFor(draftOffset, anchor);
      if (!weeks[key] || shopped.some((r) => r.week_start === key && r.shopped_at) || busy) return;
      makePlan(draftOffset, profile, { quiet: true });
    }, 3000);
    return () => clearTimeout(t);
    /* eslint-disable-next-line */
  }, [settingsSig, booted]);

  async function makePlan(offset = weekOffset, prof = profile, { quiet = false, rules: rulesArg } = {}) {
    setBusy(true); setConfirmNew(false);
    const tg = calculateTargets(prof);
    // Callers can pass rules explicitly: React state lags a just-saved rule by a
    // render, and generating without it would silently drop what he just asked for.
    const rs = rulesArg || rules;
    const opts = { ...interpretRules(rs), blocked: excludeDisliked(prof.dislikes || []), days: daysFrom(weekStartFor(offset, anchor)),
      out: parseOut(store.prefFrom(prof, "eat_out", store.DEFAULT_EAT_OUT)) };
    const p = generateWeek(tg, prof.budget_cap || 68, 60, opts);
    const key = weekStartFor(offset, anchor);
    setWeeks((w) => ({ ...w, [key]: p }));
    setShopOffset(offset);   // the shop follows the plan you just generated
    try {
      await store.saveWeekVersion(key, p, tg, prof.budget_cap || 68);
      // Only cravings that actually made it into this plan are spent. One that
      // didn't land keeps its turn, and generating a week a craving wasn't for
      // no longer throws it away.
      const spent = appliedRules(p, opts.matched).filter((m) => m.kind === "craving" && m.id);
      if (spent.length) { await store.removeRules(spent.map((m) => m.id)); await loadRules(); }
    } catch (e) { console.error(e); flash("Generated but not saved"); }
    setBusy(false);
    if (quiet) flash(`${labelFor(offset)} rebuilt around your new rules`);
    else flash(offset === weekOffset ? "New plan ready" : `${labelFor(offset)} planned`);
  }

  /** "I'm shopping today". One action: the week starts today, a fresh plan is
   *  built from today, the pantry is brought up to date, and the full list is
   *  on screen. No dates to enter; the week is whatever day he says it is. */
  async function shopToday() {
    if (startingShop.current) return;
    startingShop.current = true; setConfirmToday(false); setBusy(true);
    const todayKey = iso(new Date());
    // Everything about the week that's ending is read now, before the anchor moves.
    const endingPlan = weeks[weekStartFor(0, anchor)];
    const endingSince = shopped.length ? sinceShop : null;
    const dayIso = (di) => iso(dateForDay(0, di, anchor));
    const oldStart = dayIso(0), oldEnd = dayIso(6);
    try {
      const tg = calculateTargets(profile);
      const cap = profile.budget_cap || 68;
      const opts = { ...interpretRules(rules), blocked: excludeDisliked(profile.dislikes || []), days: daysFrom(todayKey), out: parseOut(eatOut) };
      const p = generateWeek(tg, cap, 60, opts);
      await store.startWeek(todayKey, p, tg, cap);
      const spent = appliedRules(p, opts.matched).filter((m) => m.kind === "craving" && m.id);
      if (spent.length) { try { await store.removeRules(spent.map((m) => m.id)); await loadRules(); } catch {} }

      let settled = null;
      if (endingSince !== null) {
        try {
          const logsThen = await store.getLogsForRange(oldStart, oldEnd);
          settled = await store.settlePantry({ plan: endingPlan, daysSince: endingSince, logs: logsThen, allIngredients, products, dayIso });
        } catch (e) { console.error(e); flash("Couldn't update the pantry, so the list may be short. Check Pantry."); }
      }
      await Promise.all([loadShopped(), loadPantry()]);
      setWeeks((w) => ({ ...w, [todayKey]: p }));
      setWeekOffset(0); setShopOffset(0); setDayIdx(0); setChecked({}); setTab("groceries");
      if (settled) flash(settled.expired.length ? `New week from today. ${settled.expired.length} out-of-date item${settled.expired.length === 1 ? "" : "s"} cleared from the pantry` : "New week from today");
    } catch (e) {
      console.error(e);
      flash("Couldn't start the week. Nothing was changed, so try again.");
    }
    setBusy(false); startingShop.current = false;
  }

  async function applyPlan(next) {
    const fixed = next.map((d) => ({ ...d, totals: d.meals.reduce((a, m) => ({ kcal: Math.round(a.kcal + m.kcal), protein: Math.round(a.protein + m.protein) }), { kcal: 0, protein: 0 }) }));
    setWeeks((w) => ({ ...w, [wsKey]: fixed }));
    try { await store.saveWeek(wsKey, fixed, targets, profile.budget_cap || 68); } catch {}
  }

  /* ------- logging ------- */
  /** Logging a meal as eaten is the only thing that spends pantry stock, so
   *  every change of state has to settle up in BOTH directions. Consumption
   *  used to be one-way: un-ticking left the stock spent, so tick/untick/tick
   *  charged the pantry twice for one meal. */
  async function settlePantry(meal, wasEaten, isEaten) {
    if (!meal?.items || wasEaten === isEaten) return;
    const items = meal.items.filter(([id]) => id !== "whey");
    if (isEaten) await store.consumeIngredients(items);
    else await store.restoreIngredients(items);
    await loadPantry();
  }

  /** Put a log row back exactly as it was — in the database as well as on
   *  screen, and in the pantry too. `applied` is the status the action being
   *  undone had just written. */
  async function restoreLog(meal, date, prev, applied) {
    const slot = meal.slot;
    setLogs((p) => { const n = { ...p }; if (prev) n[`${date}|${slot}`] = prev; else delete n[`${date}|${slot}`]; return n; });
    try {
      if (prev) await store.logMeal({ date, slot, status: prev.status, mealName: prev.meal_name, kcal: prev.kcal, protein: prev.protein, carbs: prev.carbs, fat: prev.fat, note: prev.note });
      else await store.clearMeal(date, slot);
      await settlePantry(meal, applied === "eaten", prev?.status === "eaten");
      // A home meal that was logged here comes back with its packets.
      const pk = packetsFromNote(prev?.note);
      if (pk) { await store.recordHomeMeal({ date, slot, packets: pk }); await loadHome(); }
    } catch {}
  }

  /** When a log row that used freezer packets is replaced or cleared, the
   *  packets go back on the count. Returns what was freed (restoreLog re-takes it on undo). */
  async function freeHome(date, slot, prev) {
    const pk = packetsFromNote(prev?.note);
    if (!pk) return null;
    try { await store.unrecordHomeMeal({ date, slot }); await loadHome(); } catch {}
    return pk;
  }

  async function mark(meal, status) {
    const date = iso(dateForDay(weekOffset, dayIdx, anchor));
    const prev = logs[`${date}|${meal.slot}`];

    if (status === "ate_out") {
      // Editing an existing estimate, not starting a fresh one — prefill it.
      setAteOutText(hasEstimate(prev) ? (prev.note || prev.meal_name || "") : "");
      setAteOutNum(hasEstimate(prev) ? { kcal: String(Math.round(prev.kcal)), protein: String(Math.round(prev.protein || 0)) } : { kcal: "", protein: "" });
      setAteOut({ meal, date, existing: prev });
      return;
    }
    // Ticking "eaten" on top of a real estimate would swap what he actually ate
    // for the planned meal's macros. Ask first — this is the exact silent
    // overwrite that made the burger revert to the planned wrap.
    if (status === "eaten" && hasEstimate(prev)) { setOverwrite({ meal, date, existing: prev }); return; }

    await freeHome(date, meal.slot, prev);
    const mac = analyseDay([meal], allIngredients);
    setLogs((p) => {
      const n = { ...p };
      if (status) n[`${date}|${meal.slot}`] = { log_date: date, slot: meal.slot, status, meal_name: meal.name, ...mac };
      else delete n[`${date}|${meal.slot}`];
      return n;
    });
    try {
      if (status) {
        await store.logMeal({ date, slot: meal.slot, status, mealName: meal.name, kcal: mac.kcal, protein: mac.protein, carbs: mac.carbs, fat: mac.fat });
      } else {
        await store.clearMeal(date, meal.slot);
      }
      await settlePantry(meal, prev?.status === "eaten", status === "eaten");
    } catch {}
    // Clearing a log used to happen with no toast and no undo at all.
    flash(status
      ? `Logged ${dayName(weekOffset, dayIdx)} ${slotOf(meal)}: ${meal.name}, ${Math.round(mac.kcal)} kcal`
      : `Cleared ${dayName(weekOffset, dayIdx)} ${slotOf(meal)} log`,
      () => restoreLog(meal, date, prev, status));
  }

  /** Go ahead and log the planned meal over an estimate, after confirming. */
  async function confirmOverwrite() {
    const { meal, date, existing } = overwrite; setOverwrite(null);
    await freeHome(date, meal.slot, existing);
    const mac = analyseDay([meal], allIngredients);
    setLogs((p) => ({ ...p, [`${date}|${meal.slot}`]: { log_date: date, slot: meal.slot, status: "eaten", meal_name: meal.name, ...mac } }));
    try {
      await store.logMeal({ date, slot: meal.slot, status: "eaten", mealName: meal.name, kcal: mac.kcal, protein: mac.protein, carbs: mac.carbs, fat: mac.fat });
      await settlePantry(meal, existing?.status === "eaten", true);
    } catch {}
    flash(`Replaced ${dayName(weekOffset, dayIdx)} ${slotOf(meal)} with the planned meal`,
      () => restoreLog(meal, date, existing, "eaten"));
  }

  async function clearAteOut() {
    const { meal, date, existing } = ateOut; setAteOut(null);
    await freeHome(date, meal.slot, existing);
    setLogs((p) => { const n = { ...p }; delete n[`${date}|${meal.slot}`]; return n; });
    try {
      await store.clearMeal(date, meal.slot);
      await settlePantry(meal, existing?.status === "eaten", false);
    } catch {}
    flash(`Cleared ${dayName(weekOffset, dayIdx)} ${slotOf(meal)} log`,
      () => restoreLog(meal, date, existing, null));
  }

  async function confirmAteOut(desc, manual = {}) {
    const { meal, date, existing } = ateOut; setAteOut(null);
    const text = desc?.trim();
    const keep = hasEstimate(existing);
    const typedKcal = Number(manual.kcal) > 0 ? Number(manual.kcal) : 0;
    const typedProtein = Number(manual.protein) > 0 ? Number(manual.protein) : 0;
    await freeHome(date, meal.slot, existing);
    // Numbers he typed win. Otherwise hold on to the macros already on the row
    // while the AI (if it is on) works out new ones; writing zeroes first made
    // the day's totals drop to nothing and jump back.
    let mac;
    if (typedKcal) {
      // Carbs and fat aren't asked for: a typical split of what's left after protein.
      const fat = Math.round(typedKcal * 0.3 / 9);
      mac = { kcal: typedKcal, protein: typedProtein, fat, carbs: Math.max(0, Math.round((typedKcal - typedProtein * 4 - fat * 9) / 4)) };
    } else if (keep) mac = { kcal: existing.kcal, protein: existing.protein, carbs: existing.carbs, fat: existing.fat };
    else mac = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
    const name = text || (keep ? existing.meal_name : "ate out");
    const note = text || existing?.note;

    setLogs((p) => ({ ...p, [`${date}|${meal.slot}`]: { log_date: date, slot: meal.slot, status: "ate_out", meal_name: name, note, ...mac } }));
    try { await store.logMeal({ date, slot: meal.slot, status: "ate_out", mealName: name, note, ...mac }); } catch {}

    if (text && AI_ON && !typedKcal) {
      // Pin where the estimate must land, or the model's own choice of day decides.
      pendingLog.current = { date, slot: meal.slot };
      setTab("ai");
      await sendMessage(`I ate out for ${meal.slot.toLowerCase()} instead of ${meal.name}. I had: ${text}. Estimate the macros and log it.`);
      pendingLog.current = null;
    } else flash(`Logged ${dayName(weekOffset, dayIdx)} ${slotOf(meal)} as eaten out${mac.kcal ? `, ${Math.round(mac.kcal)} kcal` : ""}`,
      () => restoreLog(meal, date, existing, "ate_out"));
  }

  /* ------- home food and extras ------- */
  const homeCounts = summariseHome({ varieties: home.varieties, ledger: home.ledger, today: iso(new Date()), window: store.prefFrom(profile, "home_window", HOME_WINDOW) }).counts;
  const extrasOn = (date) => Object.values(logs).filter((l) => l.log_date === date && /^Extra/.test(l.slot)).sort((x, y) => x.slot.localeCompare(y.slot, undefined, { numeric: true }));
  const nextExtraSlot = (date) => { let n = 1; while (logs[`${date}|Extra ${n}`]) n++; return `Extra ${n}`; };

  /** Home packets eaten. mode "stock": only the count drops. "extra": also an
   *  extra row on that day, so the macros count. "instead": replaces a planned
   *  meal (its ingredients stay in the kitchen, so the shop shrinks). */
  async function logHomeFood({ packets, mode, meal = null, date = iso(new Date()) }) {
    const named = packets.map((x) => ({ varietyId: x.varietyId, name: x.name, n: x.n }));
    const label = homeLabel(named, home.varieties);
    const mac = packetMacros(named, home.varieties);
    const total = named.reduce((s2, x) => s2 + x.n, 0);
    const failMsg = (e) => flash((e && e.message) || "Couldn't save that. Try again.");

    if (mode === "stock") {
      const rows = [];
      try { for (const x of named) rows.push(await store.adjustHomeStock({ variety: { id: x.varietyId, name: x.name }, delta: -x.n, reason: "eaten", date })); }
      catch (e) { for (const r of rows) await store.deleteHomeLogEntry(r.id).catch(() => {}); await loadHome(); return failMsg(e); }
      await loadHome();
      flash(`${total} packet${total === 1 ? "" : "s"} off the count`, async () => { for (const r of rows) await store.deleteHomeLogEntry(r.id); await loadHome(); });
      return;
    }

    const slot = mode === "instead" ? meal.slot : nextExtraSlot(date);
    const prev = logs[`${date}|${slot}`];
    const status = mode === "instead" ? "swapped" : "eaten";
    await freeHome(date, slot, prev);
    try { await store.recordHomeMeal({ date, slot, packets: named }); }
    catch (e) { await store.unrecordHomeMeal({ date, slot }).catch(() => {}); await freeHomeBack(date, slot, prev); await loadHome(); return failMsg(e); }
    const row = { log_date: date, slot, status, meal_name: label, ...mac, note: packetsToNote(named) };
    setLogs((p) => ({ ...p, [`${date}|${slot}`]: row }));
    try { await store.logMeal({ date, slot, status, mealName: label, kcal: mac.kcal, protein: mac.protein, carbs: mac.carbs, fat: mac.fat, note: row.note }); } catch {}
    if (mode === "instead") await settlePantry(meal, prev?.status === "eaten", false);
    await loadHome();
    flash(`${label}, ${Math.round(mac.kcal)} kcal`, async () => {
      await store.unrecordHomeMeal({ date, slot });
      if (mode === "instead") await restoreLog(meal, date, prev, "swapped");
      else { setLogs((p) => { const n = { ...p }; delete n[`${date}|${slot}`]; return n; }); try { await store.clearMeal(date, slot); } catch {} }
      await loadHome();
    });
  }
  async function freeHomeBack(date, slot, prev) {
    const pk = packetsFromNote(prev?.note);
    if (pk) { try { await store.recordHomeMeal({ date, slot, packets: pk }); } catch {} }
  }

  /** Something eaten that isn't on the plan and isn't from the freezer. Numbers typed, no AI. */
  async function logManual({ date, name, kcal, protein, carbs, fat }) {
    const slot = nextExtraSlot(date);
    const k = Number(kcal) || 0, pr = Number(protein) || 0;
    const f = fat === "" || fat == null ? Math.round(k * 0.3 / 9) : Number(fat) || 0;
    const c = carbs === "" || carbs == null ? Math.max(0, Math.round((k - pr * 4 - f * 9) / 4)) : Number(carbs) || 0;
    const row = { log_date: date, slot, status: "eaten", meal_name: name?.trim() || "Something else", kcal: k, protein: pr, carbs: c, fat: f };
    setLogs((p) => ({ ...p, [`${date}|${slot}`]: row }));
    try { await store.logMeal({ date, slot, status: "eaten", mealName: row.meal_name, kcal: k, protein: pr, carbs: c, fat: f }); } catch {}
    flash(`${row.meal_name}, ${Math.round(k)} kcal`, async () => { setLogs((p) => { const n = { ...p }; delete n[`${date}|${slot}`]; return n; }); try { await store.clearMeal(date, slot); } catch {} });
  }

  async function removeExtra(log) {
    const { log_date: date, slot } = log;
    const pk = packetsFromNote(log.note);
    setLogs((p) => { const n = { ...p }; delete n[`${date}|${slot}`]; return n; });
    try { await store.clearMeal(date, slot); if (pk) { await store.unrecordHomeMeal({ date, slot }); await loadHome(); } } catch {}
    flash(`Removed ${log.meal_name}`, async () => {
      setLogs((p) => ({ ...p, [`${date}|${slot}`]: log }));
      try { await store.logMeal({ date, slot, status: log.status, mealName: log.meal_name, kcal: log.kcal, protein: log.protein, carbs: log.carbs, fat: log.fat, note: log.note }); if (pk) { await store.recordHomeMeal({ date, slot, packets: pk }); await loadHome(); } } catch {}
    });
  }

  /* ------- pantry ------- */
  async function pantryAction(id, state) {
    const before = pantry.find((x) => x.ingredient_id === id);
    try { await store.markPantry(id, state); await loadPantry(); } catch {}
    // Name the item: the Changes control shows this text, and "Marked as run out"
    // on its own tells you nothing about what you'd be undoing.
    const what = before?.name || "item";
    const label = state === "out" ? `${what} marked run out` : state === "low" ? `${what} running low` : `${what} marked plenty`;
    flash(label, before ? async () => {
      await store.setPantryItem(id, before.name, before.quantity, before.unit, { category: before.category, low: before.low });
      loadPantry();
    } : null);
  }

  async function toggleEnough(id, on) {
    const next = on ? [...haveEnough, id] : haveEnough.filter((x) => x !== id);
    setHaveEnough(next);
    try { await store.setHaveEnough(id, on); } catch {}
    const itemName = allIngredients.find((x) => x.id === id)?.name || id;
    flash(on ? `Took ${itemName.toLowerCase()} off the list` : `Put ${itemName.toLowerCase()} back on the list`, () => {
      // Functional update — closing over `haveEnough` meant undoing after two
      // toggles restored a stale list and silently dropped the other change.
      setHaveEnough((prev) => (on ? prev.filter((x) => x !== id) : [...prev, id]));
      store.setHaveEnough(id, !on).catch(() => {});
    });
  }

  async function groceriesDone() {
    // A double-tap on a phone stocked the pantry twice and wrote two shop rows.
    if (shopping.current) return;
    const picked = grocery.items.filter((i) => checked[i.id]);
    if (!picked.length) return flash("Nothing ticked yet");
    shopping.current = true;
    setConfirmShop(null);
    try { await doGroceriesDone(picked); } finally { shopping.current = false; }
  }

  async function doGroceriesDone(picked) {
    // Snapshot before stocking so undo can restore quantities, not wipe rows.
    const priorStock = pantry.map((p) => ({ ...p }));
    try {
      await store.stockPantryFromShop(picked);
      try { await store.saveShop(iso(new Date()), picked, picked.reduce((a, i) => a + i.estCost, 0)); } catch {}
      await loadPantry();
    } catch (e) {
      // Don't fail silently — an invisible error here looks like "nothing happened".
      console.error("pantry write failed:", e);
      return flash(`Couldn't save to pantry: ${e.message || "check Supabase setup"}`);
    }
    // The shop actually happened, so this week's plan stops being a draft and
    // becomes the one being eaten from. Nothing else can tell us that.
    // Shopping today makes today the start of the week: the plan is re-keyed so
    // the cycle follows him rather than a weekday.
    const shopDate = iso(new Date());
    try { await store.markWeekShopped(shopKey, shopDate); await loadShopped(); } catch {}
    setChecked({});
    setTab("pantry");
    // Roll straight on to the next shop. Pointing shopOffset at it is enough —
    // ensureShopPlan builds the plan if there isn't one, and it's the only path
    // that does, so the two can't both generate for the same week.
    setShopOffset(Math.min(1, shopOffset + 1));
    flash(`Shopped ${picked.length} item${picked.length === 1 ? "" : "s"} into the pantry`, async () => {
      // The shop is undone in full: the week stops counting as bought, and the
      // Shop tab goes back to it rather than stranding you on next week.
      try { await store.unmarkWeekShopped(shopDate, shopKey); await loadShopped(); } catch {}
      setShopOffset(shopOffset);
      // Undo used to delete the pantry rows outright, so 300g of chicken you
      // already had before the shop vanished with it. Put back what was there.
      for (const it of picked) {
        const was = priorStock.find((p) => p.ingredient_id === it.id);
        if (was) await store.setPantryItem(was.ingredient_id, was.name, was.quantity, was.unit, { category: was.category, low: was.low });
        else await store.removePantryItem(it.id);
      }
      loadPantry();
    });
  }

  /* ------- chat ------- */
  async function sendMessage(text) {
    const next = [...chat, { role: "user", content: text }];
    setChat(next); setThinking(true);
    try {
      // The model was shown THIS week's plan while its edits landed on whichever
      // week the calendar was parked on, so asking to change next week while
      // looking at this one silently rewrote this one. Context and target are
      // now the same week, and the model is told which week that is.
      const viewingNow = weekOffset === 0;
      const { reply, actions } = await askAssistant(next, {
        week: plan, weekLabel: labelFor(weekOffset),
        planFrom: viewingNow ? todayIndex(anchor) : 0,
        swappableDays: viewingNow ? DAYS.slice(todayIndex(anchor)) : DAYS,
        pantry, targets, rules, profile, shoppedThisWeek: isShopped(0),
      });
      setChat([...next, { role: "assistant", content: reply }]);
      for (const a of actions || []) await runAction(a);
    } catch (e) { setChat([...next, { role: "assistant", content: e.message || "The assistant didn't answer. Everything else still works." }]); }
    setThinking(false);
  }
  const send = async () => { const v = input.trim(); if (!v || thinking) return; setInput(""); await sendMessage(v); };

  async function runAction(a) {
    if (!a?.type) return;
    if (a.type === "regenerate_week") return makePlan();

    if ((a.type === "swap_meal" || a.type === "set_meal") && plan) {
      const di = DAYS.indexOf(a.day); if (di < 0) return;
      const slotKey = (a.slot || "").toLowerCase();
      const list = templates[slotKey] || [];
      if (!list.length) return;

      // Candidates come from the template list, not from a freshly generated week.
      // A generated week reuses the same few cheap meals, so it often offered a
      // single alternative — and if that one was expensive the swap had nowhere
      // to go. Dislikes are filtered here so no swap can plant a blocked meal.
      const blockedHere = excludeDisliked(profile.dislikes || [])[slotKey] || [];
      const standing = interpretRules(rules).pins || [];
      const cap = profile.budget_cap || 68;
      const cur = plan[di].meals.find((m) => m.slot === a.slot);

      let candidates;
      if (a.type === "set_meal" && a.templateId) {
        if (blockedHere.includes(a.templateId)) {
          flash(`${a.templateId.replace(/_/g, " ")} uses something you won't eat`);
          return;
        }
        const tpl = list.find((t) => t.id === a.templateId);
        if (!tpl) { flash("Couldn't find that meal"); return; }
        candidates = [tpl];
      } else {
        // Nothing that would be off by that day (diced sweet potato on day
        // 6), and no fruit past the weekly allowance. A meal he names
        // outright (set_meal above) is his call.
        const unblocked = list.filter((t) => !blockedHere.includes(t.id));
        const fresh = unblocked.filter((t) => fitsDay(plan, di, a.slot, t));
        const allowed = fresh.length ? fresh : unblocked;
        const different = allowed.filter((t) => t.id !== cur?.id);
        // Shuffled so an affordable swap is still a varied one, rather than always
        // landing on the single cheapest meal in the slot.
        // Meals not already on the menu that week go first. A random pick
        // could turn Wednesday into a fourth burger night and leave two
        // different dinners all week.
        const onMenu = new Set(plan.map((d) => d.meals.find((m) => m.slot === a.slot)).filter((m) => m && !m.eatOut).map((m) => m.id));
        candidates = (different.length ? different : allowed).sort(() => Math.random() - 0.5)
          .sort((x, y) => onMenu.has(x.id) - onMenu.has(y.id));
      }
      if (!candidates.length) { flash("Couldn't find a swap that fits your rules"); return; }

      const withMeal = (tpl) => plan.map((d, i) => (i !== di ? d : setMealOnDay(d, a.slot, tpl, targets)));
      // Two escalating attempts. Trimming portions only touches the meals already
      // on the plan; rebalancing swaps meals on OTHER days, so it is a last resort
      // and it gets called out in the toast rather than happening quietly.
      const byTrim = (tpl) => { const w = trimToBudget(withMeal(tpl), targets, cap); return { tpl, week: w, cost: weekCost(w) }; };
      const byRebalance = (tpl) => {
        const w = rebalanceAfterSwap(withMeal(tpl), targets, cap, {
          protect: [{ day: a.day, slot: a.slot }], pins: standing, blocked: excludeDisliked(profile.dislikes || []),
        });
        return { tpl, week: w, cost: weekCost(w), moved: true };
      };

      // A swap that fits the budget by leaving two different dinners all week
      // is a worse plan, not a cheaper one. Variety-keeping options are tried
      // first, including by adjusting other days; only then anything that fits.
      const varied = (w) => !["Lunch", "Dinner"].includes(a.slot)
        || new Set(w.map((d) => d.meals.find((m) => m.slot === a.slot)).filter((m) => m && !m.eatOut).map((m) => m.id)).size >= 3;
      let picked = null, cheapest = null;
      const consider = (t) => { if (!cheapest || t.cost < cheapest.cost) cheapest = t; return t.cost <= cap; };
      const tryAll = (build, need) => { for (const c of candidates) { const t = build(c); if ((!need || varied(t.week)) && consider(t)) return t; } return null; };
      picked = tryAll(byTrim, true) || tryAll(byRebalance, true) || tryAll(byTrim, false) || tryAll(byRebalance, false);
      // Nothing fits, so take the least bad and say so rather than silently
      // blowing the cap — invariant 2 is the one he never wants broken quietly.
      if (!picked) picked = cheapest;
      if (!picked) { flash("Couldn't find a swap that fits your rules"); return; }

      const before = plan;
      await applyPlan(picked.week);
      const note = picked.cost > cap ? ` — £${picked.cost.toFixed(2)}, over your £${cap} cap`
        : picked.moved ? " — other meals adjusted to stay in budget" : "";
      const full = dateForDay(weekOffset, di, anchor).toLocaleDateString("en-GB", { weekday: "long" });
      // Undo used to restore React state only, leaving the swap in the database.
      flash(`Swapped ${full} ${String(a.slot).toLowerCase()} to ${picked.tpl.name}${note}`, () => applyPlan(before));
      return;
    }
    if (a.type === "add_grocery") { try { await store.addCustomItem(a.name, a.quantity || ""); setCustom(await store.getCustomItems()); flash(`Added ${a.name}`); } catch {} return; }
    if (a.type === "have_enough" && a.ingredient) return toggleEnough(a.ingredient, true);
    if (a.type === "need_again" && a.ingredient) return toggleEnough(a.ingredient, false);
    if (a.type === "pantry" && a.ingredient) return pantryAction(a.ingredient, a.state);
    if (a.type === "add_rule") { try { await store.addRule(a.text, "standing"); await loadRules(); flash("Rule saved"); } catch {} return; }
    if (a.type === "add_craving") {
      try {
        await store.addRule(a.text, "craving");
        const fresh = await store.getRules();
        setRules(fresh);
        // "Add it to next week" should change next week, not wait for the next
        // time he happens to regenerate. Never touches a week already bought for.
        const key = weekStartFor(draftOffset, anchor);
        if (!shopped.some((r) => r.week_start === key && r.shopped_at)) await makePlan(draftOffset, profile, { quiet: true, rules: fresh });
        else flash("Craving noted");
      } catch {}
      return;
    }
    if (a.type === "remove_rule") { try { const r = await store.removeRuleByText(a.match || a.text || ""); await loadRules(); flash(r ? "Rule removed" : "No matching rule"); } catch {} return; }
    if (a.type === "add_dislike" && a.item) {
      try { const p = await store.addDislike(a.item); setProfile(p); flash(`Won't plan ${a.item} again`); } catch {}
      return;
    }
    if (a.type === "remove_dislike" && a.item) {
      try { const p = await store.removeDislike(a.item); setProfile(p); flash(`${a.item} allowed again`); } catch {}
      return;
    }
    if (a.type === "set_profile" && a.field) {
      const next = { ...profile, [a.field]: a.value };
      setProfile(next); setTargets(calculateTargets(next));
      try { await store.saveProfile({ [a.field]: a.value }); } catch {}
      flash(`${a.field.replace(/_/g, " ")} updated`);
      return;
    }
    if (a.type === "log_estimate") {
      // If this estimate was requested by the "ate out" sheet, it belongs on the
      // row he tapped — not on whatever day the model named.
      // Eating happens in the real week, never the one being browsed — you can't
      // have eaten a meal next Tuesday.
      const di = a.day ? DAYS.indexOf(a.day) : (weekOffset === 0 ? dayIdx : todayIndex(anchor));
      const date = pendingLog.current?.date || iso(dateForDay(0, di >= 0 ? di : todayIndex(anchor)));
      const slot = pendingLog.current?.slot || a.slot || "Lunch";
      const row = { log_date: date, slot, status: "ate_out", meal_name: a.description || "ate out", kcal: +a.kcal || 0, protein: +a.protein || 0, carbs: +a.carbs || 0, fat: +a.fat || 0 };
      setLogs((p) => ({ ...p, [`${date}|${row.slot}`]: row }));
      try { await store.logMeal({ date, slot: row.slot, status: "ate_out", mealName: row.meal_name, kcal: row.kcal, protein: row.protein, carbs: row.carbs, fat: row.fat, note: a.description }); } catch {}
      flash(`Logged ${dateForDay(0, di >= 0 ? di : todayIndex(anchor), anchor).toLocaleDateString("en-GB", { weekday: "long" })} ${String(slot).toLowerCase()} out: ${row.meal_name}, ${row.kcal} kcal`);
    }
  }

  /* ------- derived ------- */
  const dayLog = (slot) => logs[`${iso(dateForDay(weekOffset, dayIdx, anchor))}|${slot}`];
  const consumed = (() => {
    const acc = { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0, potassium: 0 };
    if (!day) return acc;
    const date = iso(dateForDay(weekOffset, dayIdx, anchor));
    day.meals.forEach((m) => {
      const log = logs[`${date}|${m.slot}`];
      if (!log || log.status === "skipped") return;
      if (log.status === "ate_out" || log.status === "swapped") { acc.kcal += +log.kcal || 0; acc.protein += +log.protein || 0; acc.carbs += +log.carbs || 0; acc.fat += +log.fat || 0; return; }
      const mm = analyseDay([m], allIngredients);
      Object.keys(acc).forEach((k) => { acc[k] += mm[k] || 0; });
    });
    // Extras: home packets eaten on top, or anything typed in by hand.
    extrasOn(date).forEach((l) => { acc.kcal += +l.kcal || 0; acc.protein += +l.protein || 0; acc.carbs += +l.carbs || 0; acc.fat += +l.fat || 0; });
    return acc;
  })();
  const planned = day ? analyseDay(day.meals, allIngredients) : null;

  const pantrySections = [
    { key: "low", label: "Running low", items: pantry.filter((p) => p.low || Number(p.quantity) <= 0) },
    { key: "fresh", label: "Fresh this week", items: pantry.filter((p) => !p.low && Number(p.quantity) > 0 && p.category !== "cupboard") },
    { key: "cupboard", label: "Cupboard", items: pantry.filter((p) => !p.low && Number(p.quantity) > 0 && p.category === "cupboard") },
  ];

  const allTicked = grocery?.items.length > 0 && grocery.items.every((i) => checked[i.id]);

  if (bootError) {
    return (
      <div style={{ background: t.bg, minHeight: "100dvh", color: t.text, fontFamily: "Inter,system-ui,-apple-system,sans-serif", display: "flex", alignItems: "center", justifyContent: "center", padding: "calc(env(safe-area-inset-top) + 24px) 22px calc(env(safe-area-inset-bottom) + 24px)", textAlign: "center" }}>
        <div style={{ maxWidth: 320 }}>
          <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 8 }}>Couldn't load your plan</div>
          <div style={{ fontSize: 14, color: t.soft, lineHeight: 1.5, marginBottom: 20 }}>
            The database didn't answer, so nothing has been changed. Check your signal and try again.
          </div>
          <Btn kind="primary" size="lg" style={{ width: "100%" }} onClick={boot}>Try again</Btn>
          <div style={{ fontSize: 11.5, color: t.dim, marginTop: 14 }}>{bootError}</div>
        </div>
      </div>
    );
  }

  // Installed on iOS the app paints under the status bar, so the top needs the
  // same safe-area inset the bottom nav already has, or the title sits behind
  // the clock.
  return (
    <div style={{ background: t.bg, minHeight: "100dvh", color: t.text, fontFamily: "Inter,system-ui,-apple-system,sans-serif", paddingTop: "env(safe-area-inset-top)", paddingBottom: "calc(var(--nav-h) + 16px)" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap');
        *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}body{margin:0;overscroll-behavior-y:none}
        button{font-family:inherit}input,select,textarea{font-family:inherit;outline:none;font-size:16px}
        ::-webkit-scrollbar{width:6px;height:6px}::-webkit-scrollbar-thumb{background:${t.line};border-radius:3px}
        .row{display:flex}.col{display:flex;flex-direction:column}
        .stack>*+*{margin-top:10px}
        @media(min-width:900px){.wrap{max-width:860px;margin:0 auto}}
        /* One measurement for the tab bar, used everywhere that has to clear
           it. Pages used to pad a fixed 78px while the bar is 51px plus the
           home-indicator inset (34px on an iPhone), so the bottom of every
           page sat behind it, and the chat box was pinned 84px up, under it. */
        :root{--nav-h:calc(51px + env(safe-area-inset-bottom))}`}</style>

      {toast && (
        <div style={{ position: "fixed", top: "calc(env(safe-area-inset-top) + 12px)", left: 12, right: 12, zIndex: 300, display: "flex", justifyContent: "center" }}>
          <div style={{ background: t.cardHi, border: `1px solid ${t.line}`, color: t.text, padding: "11px 16px", borderRadius: 14, fontSize: 14, fontWeight: 600, display: "flex", alignItems: "center", gap: 14, boxShadow: "0 8px 24px rgba(0,0,0,.4)" }}>
            {toast.msg}
            {toast.undo && <button onClick={runUndo}
              style={{ background: "none", border: "none", color: t.peri, fontWeight: 700, fontSize: 14 }}>Undo</button>}
          </div>
        </div>
      )}

      {confirmToday && (
        <Modal onClose={() => setConfirmToday(false)} title="Shopping today?"
          body={`The week starts today and runs seven days. I'll build a fresh plan from today, bring your pantry up to date (meals from the last plan that you didn't log count as eaten, and fresh food past its date is cleared), and give you the full list.`}>
          <Btn kind="primary" size="lg" style={{ flex: 1 }} onClick={shopToday}>Start today</Btn>
          <Btn size="lg" onClick={() => setConfirmToday(false)}>Cancel</Btn>
        </Modal>
      )}

      {openMeal && <RecipePage meal={openMeal} onBack={() => setOpenMeal(null)} hob={hob} onHob={saveHob} />}

      {confirmNew && (
        <Modal onClose={() => setConfirmNew(false)} title="Generate a new plan?"
          body={`This replaces the meals for ${labelFor(weekOffset).toLowerCase()} and rebuilds the shopping list. The old plan stays in your history.`}>
          <Btn kind="primary" size="lg" style={{ flex: 1 }} onClick={() => makePlan()}>Generate</Btn>
          <Btn size="lg" onClick={() => setConfirmNew(false)}>Cancel</Btn>
        </Modal>
      )}

      {confirmShop !== null && (
        <Modal onClose={() => setConfirmShop(null)} title={`Stock the pantry with ${confirmShop} item${confirmShop === 1 ? "" : "s"}?`}
          body="This records the shop for real: what you ticked goes into your kitchen, the week is marked bought, and the next list starts. There was no confirmation here before, which made it easy to do by accident.">
          <Btn kind="good" size="lg" style={{ flex: 1 }} onClick={groceriesDone}>Yes, I bought these</Btn>
          <Btn size="lg" onClick={() => setConfirmShop(null)}>Cancel</Btn>
        </Modal>
      )}

      {pantryCheck && (
        <Modal onClose={() => dismissPantryCheck(false)} title="Shop day — quick pantry check?"
          body="Run through what actually survived the week before you shop. Anything you've run out of, or still have plenty of, changes the list.">
          <Btn kind="primary" size="lg" style={{ flex: 1 }} onClick={() => dismissPantryCheck(true)}>Check pantry</Btn>
          <Btn size="lg" onClick={() => dismissPantryCheck(false)}>Not now</Btn>
        </Modal>
      )}

      {overwrite && (
        <Modal onClose={() => setOverwrite(null)} title="Replace what you logged?"
          body={`You logged ${overwrite.existing.meal_name} here — ${Math.round(overwrite.existing.kcal)} kcal, ${Math.round(overwrite.existing.protein)}g protein. Ticking this off swaps that for the planned ${overwrite.meal.name}.`}>
          <Btn kind="primary" size="lg" style={{ flex: 1 }} onClick={confirmOverwrite}>Replace it</Btn>
          <Btn size="lg" onClick={() => setOverwrite(null)}>Keep mine</Btn>
        </Modal>
      )}

      {homeSheet && (
        <HomeFoodSheet ui={{ t, Btn, Modal }} varieties={home.varieties} counts={homeCounts}
          title={homeSheet.mode === "instead" ? "Had home food instead" : "Had a home packet too"}
          body={homeSheet.mode === "instead" ? `${homeSheet.meal.name} stays in your kitchen and the shop list shrinks to match. Pick what you had.` : "Counts on top of the day's meals. Pick what you had."}
          buttons={[{ label: homeSheet.mode === "instead" ? "Log it instead" : "Log it", onClick: (packets) => { const hs = homeSheet; setHomeSheet(null); logHomeFood({ packets, mode: hs.mode, meal: hs.meal, date: hs.date }); } }]}
          onClose={() => setHomeSheet(null)} />
      )}
      {manualSheet && <ManualSheet date={manualSheet.date} onClose={() => setManualSheet(null)} onSave={(f) => { setManualSheet(null); logManual({ date: manualSheet.date, ...f }); }} />}

      {ateOut && (
        <Modal onClose={() => setAteOut(null)}
          title={hasEstimate(ateOut.existing) ? "Change what you ate?" : "Ate out instead"}
          body={AI_ON ? "Describe it and I'll estimate the macros, or type the numbers yourself." : "Add numbers if you know them. Leave them blank to just mark it as eaten out."}>
          <div style={{ width: "100%" }}>
            <input autoFocus value={ateOutText} onChange={(e) => setAteOutText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && confirmAteOut(ateOutText, ateOutNum)}
              placeholder="what you had (optional)"
              style={{ width: "100%", padding: "13px 15px", borderRadius: 12, background: t.card, border: `1px solid ${t.line}`, color: t.text, marginBottom: 10 }} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 6 }}>
              {[["kcal", "kcal"], ["protein", "protein g"]].map(([k, l]) => (
                <label key={k} style={{ fontSize: 11, color: t.dim }}>{l}
                  <input type="number" inputMode="decimal" value={ateOutNum[k]} onChange={(e) => setAteOutNum({ ...ateOutNum, [k]: e.target.value })}
                    style={{ width: "100%", padding: "11px 12px", borderRadius: 10, background: t.card, border: `1px solid ${t.line}`, color: t.text, marginTop: 3, fontFamily: "'JetBrains Mono',monospace" }} />
                </label>
              ))}
            </div>
            <div style={{ fontSize: 12, color: t.dim, marginBottom: 14 }}>Carbs and fat are filled in as a typical split.</div>
            <div style={{ display: "flex", gap: 8 }}>
              <Btn kind="good" size="lg" style={{ flex: 1 }} onClick={() => confirmAteOut(ateOutText, ateOutNum)}>
                {Number(ateOutNum.kcal) > 0 ? "Log it" : hasEstimate(ateOut.existing) ? "Save" : "Mark as eaten out"}
              </Btn>
              {hasEstimate(ateOut.existing) || ateOut.existing
                ? <Btn kind="danger" size="lg" onClick={clearAteOut}>Clear log</Btn>
                : <Btn size="lg" onClick={() => setAteOut(null)}>Cancel</Btn>}
            </div>
          </div>
        </Modal>
      )}

      <div className="wrap" style={{ padding: "0 16px" }}>
        <header style={{ padding: "22px 0 14px" }}>
          <h1 style={{ fontSize: 25, fontWeight: 700, letterSpacing: "-.03em", margin: 0 }}>zofood</h1>
          <div style={{ fontSize: 12.5, color: t.soft, marginTop: 2 }}>
            {targets.targetKcal} kcal · {targets.protein}g protein · £{profile.budget_cap || 68}/wk
          </div>
        </header>

        {/* ---------- PLAN ---------- */}
        {tab === "plan" && (
          <>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 16, background: t.card, border: `1px solid ${t.line}`, borderRadius: 14, padding: 6 }}>
              <Btn size="sm" kind="ghost" style={{ border: "none", opacity: weekOffset <= -8 ? .3 : 1 }}
                onClick={() => { if (weekOffset > -8) { setWeekOffset((o) => o - 1); loadWeekIfNeeded(weekOffset - 1); } }}>←</Btn>
              <div style={{ textAlign: "center", flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 700 }}>{labelFor(weekOffset)}</div>
                <div style={{ fontSize: 11.5, color: t.dim }}>
                  {dateForDay(weekOffset, 0, anchor).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} – {dateForDay(weekOffset, 6, anchor).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                </div>
              </div>
              <Btn size="sm" kind="ghost" style={{ border: "none", opacity: weekOffset >= 8 ? .3 : 1 }}
                onClick={() => { if (weekOffset < 8) { setWeekOffset((o) => o + 1); loadWeekIfNeeded(weekOffset + 1); } }}>→</Btn>
            </div>

            {!plan && !booted ? (
              <div style={{ background: t.card, border: `1px solid ${t.line}`, borderRadius: 16, padding: "36px 22px", textAlign: "center", fontSize: 14, color: t.soft }}>
                Loading your plan…
              </div>
            ) : !plan ? (
              <div style={{ background: t.card, border: `1px solid ${t.line}`, borderRadius: 16, padding: "36px 22px", textAlign: "center" }}>
                <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 6 }}>Not generated yet</div>
                <div style={{ fontSize: 14, color: t.soft, marginBottom: 20, lineHeight: 1.5 }}>There's no plan for {labelFor(weekOffset).toLowerCase()}.</div>
                <Btn kind="primary" size="lg" onClick={() => makePlan(weekOffset)} disabled={busy}>{busy ? "Generating…" : "Generate now"}</Btn>
              </div>
            ) : (
              <>
                <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 6, marginBottom: 18 }}>
                  {DAYS.map((d, i) => {
                    const on = i === dayIdx, isToday = weekOffset === 0 && i === sinceShop;
                    return (
                      <button key={d} onClick={() => setDayIdx(i)}
                        style={{ flex: "1 0 60px", background: on ? t.cardHi : "transparent", border: `1px solid ${on ? t.peri : t.line}`, borderRadius: 13, padding: "10px 4px", display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: isToday ? t.peri : t.soft, textTransform: "uppercase" }}>{d}</span>
                        <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 16, fontWeight: 600, color: t.text }}>{dateForDay(weekOffset, i, anchor).getDate()}</span>
                      </button>
                    );
                  })}
                </div>

                <div style={{ background: t.card, border: `1px solid ${t.line}`, borderRadius: 16, padding: "18px 18px 20px", marginBottom: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14, flexWrap: "wrap", gap: 6 }}>
                    <span style={{ fontSize: 14.5, fontWeight: 700 }}>Eaten so far</span>
                    <span style={{ fontSize: 11.5, color: t.dim }}>full plan = {planned.kcal} kcal · {planned.protein}g</span>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
                    <MacroBar label="Calories" value={consumed.kcal} target={targets.targetKcal} unit="" color={t.amber} />
                    <MacroBar label="Protein" value={consumed.protein} target={targets.protein} unit="g" color={t.coral} />
                    <MacroBar label="Carbs" value={consumed.carbs} target={targets.carbs} unit="g" color={t.peri} />
                    <MacroBar label="Fat" value={consumed.fat} target={targets.fat} unit="g" color={t.violet} />
                    <MacroBar label="Fibre" value={consumed.fibre} target={targets.fiber} unit="g" color={t.teal} />
                    <MacroBar label="Potassium" value={consumed.potassium} target={targets.potassium} unit="mg" color={t.teal} />
                  </div>
                </div>

                <div className="stack" style={{ marginBottom: 18 }}>
                  {day.meals.map((m, i) => (
                    <MealCard key={i} meal={m} log={dayLog(m.slot)} onOpen={setOpenMeal} onMark={mark} onReplace={AI_ON ? replaceMeal : null} readOnly={weekOffset !== 0} missing={missingFor(m, weekOffset, dayIdx)}
                      onHome={Object.values(homeCounts).some((n) => n > 0) ? (mm) => setHomeSheet({ meal: mm, date: iso(dateForDay(weekOffset, dayIdx, anchor)), mode: "instead" }) : null} />
                  ))}
                </div>

                {weekOffset === 0 && (() => {
                  const date = iso(dateForDay(weekOffset, dayIdx, anchor));
                  const ex = extrasOn(date);
                  return (
                    <div style={{ marginBottom: 18 }}>
                      {ex.length > 0 && <div style={{ fontSize: 11, fontWeight: 700, color: t.soft, textTransform: "uppercase", letterSpacing: ".1em", margin: "2px 0 8px" }}>Also had</div>}
                      <div className="stack" style={{ marginBottom: 10 }}>
                        {ex.map((l) => (
                          <div key={l.slot} style={{ display: "flex", alignItems: "center", gap: 10, background: t.card, border: `1px solid ${t.line}`, borderRadius: 14, padding: "11px 14px" }}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: 15, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.meal_name}</div>
                              <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 12.5, color: t.soft }}>{Math.round(l.kcal)} kcal · {Math.round(l.protein)}g protein</div>
                            </div>
                            <button aria-label="remove" onClick={() => removeExtra(l)} style={{ background: "none", border: "none", color: t.dim, fontSize: 20, padding: "4px 8px" }}>×</button>
                          </div>
                        ))}
                      </div>
                      <div style={{ display: "flex", gap: 8 }}>
                        {Object.values(homeCounts).some((n) => n > 0) && <Btn size="sm" kind="solid" style={{ flex: 1 }} onClick={() => setHomeSheet({ date, mode: "extra" })}>Had a home packet too</Btn>}
                        <Btn size="sm" kind="solid" style={{ flex: 1 }} onClick={() => setManualSheet({ date })}>Log something else</Btn>
                      </div>
                    </div>
                  );
                })()}

                <Btn kind="ghost" size="md" style={{ width: "100%" }} onClick={() => setConfirmNew(true)} disabled={busy}>
                  {busy ? "Generating…" : "Generate a new plan"}
                </Btn>
              </>
            )}
          </>
        )}

        {/* ---------- GROCERIES ---------- */}
        {overdue && (tab === "plan" || tab === "groceries") && (
          <div style={{ background: "rgba(245,169,98,.08)", border: `1px solid rgba(245,169,98,.35)`, borderRadius: 14, padding: "13px 15px", marginBottom: 14 }}>
            <div style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 4 }}>
              You're {sinceShop - 6} day{sinceShop - 6 === 1 ? "" : "s"} past this plan
            </div>
            <div style={{ fontSize: 13, color: t.soft, lineHeight: 1.5, marginBottom: 11 }}>
              It covered the seven days from your last shop on {dateForDay(0, 0, anchor).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}.
              Nothing was bought for since, so these days have no meals rather than being quietly rolled into a new week.
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <Btn kind="good" size="sm" style={{ flex: 1 }} onClick={() => setConfirmToday(true)}>I'm shopping today</Btn>
              <Btn size="sm" onClick={() => makePlan(0)}>Extend this one</Btn>
            </div>
          </div>
        )}

        {tab === "groceries" && staleShop && (
          <div style={{ background: "rgba(245,169,98,.08)", border: `1px solid rgba(245,169,98,.35)`, borderRadius: 14, padding: "13px 15px", marginBottom: 14 }}>
            <div style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 4 }}>Did you shop this week?</div>
            <div style={{ fontSize: 13, color: t.soft, lineHeight: 1.5, marginBottom: 11 }}>
              This week still reads as not bought. If you went and didn't tap “Groceries done”,
              your pantry is out of date and these amounts are too high.
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <Btn kind="good" size="sm" style={{ flex: 1 }} onClick={() => {
                setShopOffset(0); setChecked({}); dismissShopCheck();
                flash("Tick what you actually bought, then Groceries done");
              }}>I already shopped</Btn>
              <Btn size="sm" onClick={dismissShopCheck}>Not yet</Btn>
            </div>
          </div>
        )}

        {tab === "groceries" && (
          <>
            {/* One navigator for the whole tab, above everything, so the week
                you're looking at is never in doubt. Browsing here changes which
                week's data you see; it never changes what the app thinks the
                date is — that comes from weekStartFor(0, anchor) inside shopView. */}
            {tab === "groceries" && (
              <div style={{ marginBottom: 12 }}>
                <Btn kind="good" size="lg" style={{ width: "100%" }} disabled={busy} onClick={() => setConfirmToday(true)}>
                  {busy ? "Working…" : shopped.length && sinceShop === 0 ? "Rebuild the plan from today" : "I'm shopping today"}
                </Btn>
                <div style={{ fontSize: 12.5, color: t.dim, marginTop: 7, textAlign: "center", lineHeight: 1.45 }}>
                  {preFirstShop ? "Nothing bought yet, so the kitchen starts empty and this is the full list."
                    : "Starts the week today, builds a fresh plan and gives you the full list."}
                </div>
              </div>
            )}

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 14, background: t.card, border: `1px solid ${t.line}`, borderRadius: 14, padding: 6 }}>
              <Btn size="sm" kind="ghost" style={{ border: "none", opacity: shopOffset <= -8 ? .3 : 1 }}
                onClick={() => { if (shopOffset > -8) { setShopOffset(shopOffset - 1); setChecked({}); } }}>←</Btn>
              <div style={{ textAlign: "center", flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 700 }}>{view.label}</div>
                <div style={{ fontSize: 11.5, color: view.bought ? t.teal : t.dim }}>
                  {preFirstShop && !view.readOnly ? "Not shopped yet" : view.status}{view.readOnly ? " · history" : ""}
                </div>
              </div>
              <Btn size="sm" kind="ghost" style={{ border: "none", opacity: shopOffset >= 8 ? .3 : 1 }}
                onClick={() => { if (shopOffset < 8) { setShopOffset(shopOffset + 1); setChecked({}); } }}>→</Btn>
            </div>
          </>
        )}

        {tab === "groceries" && !view.showList && (
          <div style={{ background: t.card, border: `1px solid ${t.line}`, borderRadius: 16, padding: "36px 22px", textAlign: "center" }}>
            <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 6 }}>
              {busy ? "Building the list…"
                : view.empty === "nothing-left" ? "Nothing left to buy"
                : view.empty === "all-covered" ? "Nothing to buy"
                : view.readOnly ? "No plan saved" : "No plan yet"}
            </div>
            <div style={{ fontSize: 14, color: t.soft, marginBottom: view.canGenerate && !busy ? 20 : 0, lineHeight: 1.5 }}>
              {busy ? `Putting ${view.label.toLowerCase()}'s meals together.`
                : view.empty === "nothing-left" ? `${view.status.replace("✓ ", "")}, and the kitchen already covers the rest of the week.`
                : view.empty === "all-covered" ? "Your pantry already covers every meal on this plan."
                : view.readOnly ? `No plan was ever saved for ${view.label.toLowerCase()}.`
                : `The list is built from ${view.label.toLowerCase()}'s meals, and there's no plan for it yet.`}
            </div>
            {view.canGenerate && !busy && <Btn kind="primary" size="lg" onClick={() => makePlan(shopOffset)}>Generate now</Btn>}
          </div>
        )}

        {tab === "groceries" && view.showList && grocery && (
          <>
            <h2 style={{ fontSize: 21, fontWeight: 700, margin: "0 0 12px" }}>{view.readOnly ? "What you bought" : "Shopping list"}</h2>
            {/* Two numbers, because they answer different questions. The till
                is what this order costs today. Per week spreads things that
                last several weeks (oil, rigatoni, sauces) over those weeks, and
                it's what the budget is measured on. Showing only one left a
                £13 surprise at checkout. */}
            {(() => {
              const cap = profile.budget_cap || 68;
              const longer = grocery.items.filter((i) => i.estCost - i.weeklyCost > 0.05);
              const diff = grocery.estimatedTotal - grocery.weeklyCost;
              return (
                <div style={{ background: t.card, border: `1px solid ${t.line}`, borderRadius: 14, padding: "12px 14px", marginBottom: 14 }}>
                  <div style={{ display: "flex", gap: 12 }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: t.soft, textTransform: "uppercase", letterSpacing: ".06em" }}>At the till</div>
                      <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 22, fontWeight: 600 }}>£{grocery.estimatedTotal.toFixed(2)}</div>
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: t.soft, textTransform: "uppercase", letterSpacing: ".06em" }}>Per week</div>
                      <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 22, fontWeight: 600, color: grocery.weeklyCost <= cap ? t.teal : t.coral }}>£{grocery.weeklyCost.toFixed(2)}</div>
                      <div style={{ fontSize: 11.5, color: t.dim }}>budget £{cap}</div>
                    </div>
                  </div>
                  {diff > 0.5 && longer.length > 0 && (
                    <div style={{ fontSize: 12.5, color: t.soft, marginTop: 8, lineHeight: 1.45 }}>
                      The till is £{diff.toFixed(2)} more because {longer.length > 3 ? `${longer.length} items (${longer.slice(0, 3).map((i) => i.name.toLowerCase()).join(", ")} and more)` : longer.map((i) => i.name.toLowerCase()).join(", ")} {longer.length === 1 ? "lasts" : "last"} more than a week, so only a share counts against this week.
                    </div>
                  )}
                  {diff < -0.5 && (
                    <div style={{ fontSize: 12.5, color: t.soft, marginTop: 8, lineHeight: 1.45 }}>
                      The till is £{(-diff).toFixed(2)} less because some of this week's food is already in your kitchen.
                    </div>
                  )}
                  <div style={{ fontSize: 11.5, color: t.dim, marginTop: 8 }}>
                    Prices from {new Date(catalogue.scannedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}. Offers change, so the till can differ.
                  </div>
                </div>
              );
            })()}
            <p style={{ fontSize: 13.5, color: t.soft, margin: "0 0 14px" }}>
              {grocery.items.length} items
              {view.canEditItems && ` · ${Object.values(checked).filter(Boolean).length} in basket`}
              {view.bought && !view.readOnly && <span style={{ color: t.teal }}> · already shopped, this is what's still missing</span>}
            </p>

            {view.canMarkShopped && (
              <div style={{ display: "flex", gap: 8, marginBottom: 18 }}>
                <Btn kind="solid" size="md" style={{ flex: 1 }}
                  onClick={() => setChecked(allTicked ? {} : Object.fromEntries(grocery.items.map((i) => [i.id, true])))}>
                  {allTicked ? "Clear all" : "Select all"}
                </Btn>
                <Btn kind="good" size="md" style={{ flex: 1.4 }}
                  onClick={() => setConfirmShop(grocery.items.filter((i) => checked[i.id]).length)}>Groceries done →</Btn>
              </div>
            )}

            {grocery.byAisle.map((sec) => (
              <div key={sec.aisle} style={{ marginBottom: 22 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: t.soft, textTransform: "uppercase", letterSpacing: ".1em", marginBottom: 9 }}>{AISLE[sec.aisle]}</div>
                <div className="stack">
                  {sec.items.map((it) => (
                    <div key={it.id} style={{ background: t.card, border: `1px solid ${t.line}`, borderRadius: 14, overflow: "hidden", opacity: checked[it.id] ? .5 : 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 14px" }}>
                        <button onClick={() => view.canEditItems && setChecked((p) => ({ ...p, [it.id]: !p[it.id] }))}
                          style={{ width: 26, height: 26, borderRadius: 8, border: `2px solid ${checked[it.id] ? t.teal : t.line}`, background: checked[it.id] ? t.teal : "transparent", color: t.bg, fontWeight: 700, fontSize: 15, flexShrink: 0, opacity: view.canEditItems ? 1 : .4 }}>
                          {checked[it.id] ? "✓" : ""}
                        </button>
                        <div style={{ flex: 1, minWidth: 0 }} onClick={() => setGuide((g) => ({ ...g, [it.id]: !g[it.id] }))}>
                          <div style={{ fontSize: 15.5, fontWeight: 600, textDecoration: checked[it.id] ? "line-through" : "none" }}>
                            <span style={{ color: t.peri, fontFamily: "'JetBrains Mono',monospace", marginRight: 7 }}>{it.display}</span>{it.name}
                          </div>
                          <div style={{ fontSize: 12, color: t.dim, marginTop: 2 }}>
                            {it.product ? `${it.product} · ` : ""}£{it.estCost.toFixed(2)}{it.note ? ` · ${it.note}` : it.longLife ? " · lasts weeks" : ""}
                            {it.usedIn?.length ? ` · for ${it.usedIn.length} meal${it.usedIn.length === 1 ? "" : "s"}` : ""}
                          </div>
                        </div>
                        {/* This lived inside the how-to-pick panel, so it only
                            existed for items that had shopping guidance and only
                            after you tapped. It's the row's second real action. */}
                        {view.canEditItems && (
                          <Btn size="sm" kind="solid" style={{ flexShrink: 0 }}
                            onClick={(e) => { e.stopPropagation(); toggleEnough(it.id, true); }}>
                            Have enough
                          </Btn>
                        )}
                      </div>
                      {guide[it.id] && (it.usedIn?.length > 0 || it.guide) && (
                        <div style={{ padding: "12px 14px 14px 52px", borderTop: `1px solid ${t.line}` }}>
                          {it.usedIn?.length > 0 && (
                            <>
                              <div style={{ fontSize: 10.5, fontWeight: 700, color: t.peri, textTransform: "uppercase", letterSpacing: ".06em", marginBottom: 6 }}>What it's for</div>
                              <div style={{ marginBottom: it.guide ? 14 : 0 }}>
                                {it.usedIn.map((u, i) => (
                                  <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, padding: "4px 0" }}>
                                    <div style={{ fontSize: 14, lineHeight: 1.45, minWidth: 0 }}>
                                      <span style={{ color: t.soft, fontWeight: 600 }}>{u.day} {u.slot.toLowerCase()}</span>
                                      <span style={{ color: t.dim }}> · </span>{u.meal}
                                    </div>
                                    {/* Grams mean nothing at the shelf; this is the
                                        same kitchen wording the recipe uses. */}
                                    <span style={{ fontSize: 12.5, color: t.dim, fontFamily: "'JetBrains Mono',monospace", flexShrink: 0 }}>{kitchenAmount(it.id, u.qty)}</span>
                                  </div>
                                ))}
                              </div>
                            </>
                          )}
                          {it.guide && (
                            <>
                              <div style={{ fontSize: 10.5, fontWeight: 700, color: t.teal, textTransform: "uppercase", letterSpacing: ".06em", marginBottom: 4 }}>Go for</div>
                              <div style={{ fontSize: 14, lineHeight: 1.55, marginBottom: 10 }}>{it.guide.pick}</div>
                              <div style={{ fontSize: 10.5, fontWeight: 700, color: t.coral, textTransform: "uppercase", letterSpacing: ".06em", marginBottom: 4 }}>Avoid</div>
                              <div style={{ fontSize: 14, lineHeight: 1.55 }}>{it.guide.avoid}</div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {haveEnough.length > 0 && view.canEditItems && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: t.soft, textTransform: "uppercase", letterSpacing: ".1em", marginBottom: 9 }}>Skipping — you said you have enough</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                  {haveEnough.map((id) => {
                    const ing = allIngredients.find((x) => x.id === id);
                    return <Btn key={id} size="sm" onClick={() => toggleEnough(id, false)} style={{ borderRadius: 100 }}>{ing?.name || id} <span style={{ color: t.peri }}>+ add back</span></Btn>;
                  })}
                </div>
              </div>
            )}

            <AddItem onAdd={async (n, q) => { try { await store.addCustomItem(n, q); setCustom(await store.getCustomItems()); flash("Added"); } catch {} }} />
            {custom.length > 0 && (
              <div className="stack" style={{ marginTop: 14 }}>
                {custom.map((c) => (
                  <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 10, background: t.card, border: `1px solid ${t.line}`, borderRadius: 14, padding: "13px 14px" }}>
                    <span style={{ flex: 1, fontSize: 15 }}>{c.name}</span>
                    <span style={{ fontSize: 13, color: t.soft }}>{c.quantity}</span>
                    <button onClick={async () => { await store.deleteCustomItem(c.id); setCustom(await store.getCustomItems()); }} style={{ background: "none", border: "none", color: t.dim, fontSize: 20 }}>×</button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ---------- PANTRY ---------- */}
        {tab === "pantry" && (
          <>
            <h2 style={{ fontSize: 21, fontWeight: 700, margin: "0 0 4px" }}>Your kitchen</h2>
            <p style={{ fontSize: 13.5, color: t.soft, margin: "0 0 18px" }}>
              {pantry.length ? "The shopping list checks this first, so you don't buy things twice." : "Empty for now — tick things off in Shop and hit \u201cGroceries done\u201d to fill it."}
            </p>
            {pantrySections.map((sec) => sec.items.length > 0 && (
              <div key={sec.key} style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: sec.key === "low" ? t.coral : t.soft, textTransform: "uppercase", letterSpacing: ".1em", marginBottom: 9 }}>{sec.label}</div>
                <div className="stack">
                  {sec.items.map((it) => (
                    <div key={it.ingredient_id} style={{ background: t.card, border: `1px solid ${sec.key === "low" ? "rgba(255,122,122,.3)" : t.line}`, borderRadius: 14, padding: "13px 14px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, marginBottom: 10 }}>
                        <span style={{ fontSize: 15.5, fontWeight: 600 }}>{it.name}</span>
                        <span style={{ fontSize: 13.5, color: t.soft, fontFamily: "'JetBrains Mono',monospace" }}>
                          {Number(it.quantity) > 0 ? kitchenAmount(it.ingredient_id, Math.round(Number(it.quantity))) : "none left"}
                        </span>
                      </div>
                      <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
                        <Btn size="sm" onClick={() => pantryAction(it.ingredient_id, "out")}>Ran out</Btn>
                        <Btn size="sm" onClick={() => pantryAction(it.ingredient_id, "low")}>Running low</Btn>
                        <Btn size="sm" onClick={() => pantryAction(it.ingredient_id, "plenty")}>Got plenty</Btn>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </>
        )}

        {/* ---------- AI ---------- */}
        {tab === "ai" && (
          <div style={{ display: "flex", flexDirection: "column", minHeight: "calc(100dvh - env(safe-area-inset-top) - var(--nav-h) - 140px)" }}>
            <h2 style={{ fontSize: 21, fontWeight: 700, margin: "0 0 4px" }}>zofood ai</h2>
            <p style={{ fontSize: 13.5, color: t.soft, margin: "0 0 16px" }}>It can change your plan, list, pantry and settings — just ask.</p>

            {chat.length === 0 && (
              <div className="stack" style={{ marginBottom: 16 }}>
                {["swap tomorrow's dinner", "I always want a burger on Fridays", "I'm out of rice", "no avocado in the shop, what else?", "I fancy Thai food this week"].map((s) => (
                  <button key={s} onClick={() => setInput(s)} style={{ width: "100%", textAlign: "left", background: t.card, border: `1px solid ${t.line}`, borderRadius: 13, padding: "13px 15px", fontSize: 14, color: t.soft }}>{s}</button>
                ))}
              </div>
            )}

            <div style={{ flex: 1 }}>
              <div className="stack">
                {chat.map((m, i) => (
                  <div key={i} style={{ background: m.role === "user" ? t.cardHi : t.card, border: `1px solid ${t.line}`, borderRadius: 14, padding: "13px 15px", marginLeft: m.role === "user" ? 28 : 0, marginRight: m.role === "user" ? 0 : 28 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: t.dim, textTransform: "uppercase", letterSpacing: ".08em", marginBottom: 5 }}>{m.role === "user" ? "you" : "zofood"}</div>
                    <div style={{ fontSize: 14.5, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{m.content}</div>
                  </div>
                ))}
                {thinking && <div style={{ fontSize: 13.5, color: t.dim, padding: "6px 2px" }}>thinking…</div>}
                <div ref={chatEnd} />
              </div>
            </div>

            <div style={{ position: "sticky", bottom: "calc(var(--nav-h) + 8px)", background: t.bg, paddingTop: 12, display: "flex", gap: 8 }}>
              <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()}
                placeholder="ask anything…"
                style={{ flex: 1, background: t.card, border: `1px solid ${t.line}`, borderRadius: 13, padding: "14px 15px", color: t.text }} />
              <Btn kind="primary" size="lg" onClick={send} disabled={thinking} style={{ padding: "0 18px" }}>→</Btn>
            </div>
          </div>
        )}

        {/* ---------- HOME MEALS ---------- */}
        {tab === "home" && (
          <HomeStock ui={{ t, Btn, Modal, Section, Empty }} flash={flash} today={iso(new Date())} profile={profile} home={home} reloadHome={loadHome} logHomeFood={logHomeFood} />
        )}

        {/* ---------- SETTINGS ---------- */}
        {tab === "settings" && (
          <>
            <h2 style={{ fontSize: 21, fontWeight: 700, margin: "0 0 4px" }}>Goals</h2>
            <p style={{ fontSize: 13.5, color: t.soft, margin: "0 0 18px", lineHeight: 1.5 }}>Change anything here and your targets update straight away. The next plan you haven't shopped for rebuilds around it.</p>

            <div style={{ background: t.card, border: `1px solid ${t.line}`, borderRadius: 16, padding: "16px 18px", marginBottom: 22 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 34, fontWeight: 700 }}>{targets.targetKcal}</span>
                <span style={{ fontSize: 14, color: t.soft }}>kcal a day</span>
                <span style={{ marginLeft: "auto", fontSize: 11.5, color: pins.kcal || pins.protein ? t.amber : t.dim }}>{pins.kcal || pins.protein ? "some numbers pinned by you" : "worked out for you"}</span>
              </div>
              <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 13, color: t.soft, marginTop: 6 }}>{targets.protein}g protein · {targets.carbs}g carbs · {targets.fat}g fat</div>
            </div>

            <Section title="You">
              <Field label="Weight (kg)" type="number" value={profile.weight_kg} onSave={(v) => saveField("weight_kg", +v)} />
              <Field label="Training days per week" type="number" value={profile.training_days} onSave={(v) => saveField("training_days", +v)} />
            </Section>

            <Section title="Goal" note={({ maintain: "Hold weight.", recomp: "Eat a little under maintenance while training hard. Slow.", mild_cut: "A steady, gentle cut.", cut: "A faster cut. Hard to keep up with five sessions a week.", lean_bulk: "A small surplus for slow, clean gain.", bulk: "A bigger surplus. Some fat comes with it." })[profile.goal]}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                {GOALS.map(([id, label]) => (
                  <button key={id} onClick={() => profile.goal !== id && saveField("goal", id)}
                    style={{ padding: "10px 14px", borderRadius: 100, border: `1px solid ${profile.goal === id ? t.peri : t.line}`, background: profile.goal === id ? "rgba(124,156,255,.15)" : "transparent", color: profile.goal === id ? t.peri : t.soft, fontSize: 14, fontWeight: 600 }}>{label}</button>
                ))}
              </div>
            </Section>

            <Section title="Pin your own numbers" note="Leave a box empty to keep it automatic. Pinned numbers win over the goal.">
              <Field label={`Calories (auto ${autoTargets.targetKcal})`} type="number" value={pins.kcal ?? ""} onSave={(v) => savePin("kcal", v)} />
              <Field label={`Protein g (auto ${autoTargets.protein})`} type="number" value={pins.protein ?? ""} onSave={(v) => savePin("protein", v)} />
              {(pins.kcal || pins.protein) && <Btn size="sm" kind="ghost" onClick={() => resetPins()}>Back to automatic</Btn>}
            </Section>

            <Section title="Budget and cooking">
              <Field label="Weekly budget (£)" type="number" value={profile.budget_cap} onSave={(v) => saveField("budget_cap", +v)} />
              <Field label="Max cook time (min)" type="number" value={profile.max_cook_minutes} onSave={(v) => saveField("max_cook_minutes", +v)} />
            </Section>

            <Section title="Eating out" note={`Meals left off the plan each week, so nothing is bought for them. ${21 - eatOut.length} of 21 meals planned.`}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6, alignItems: "center" }}>
                {DAY_ORDER_NAMES.map((d) => (
                  <React.Fragment key={d}>
                    <div style={{ fontSize: 13.5, color: t.soft }}>{d}</div>
                    {["Lunch", "Dinner"].map((slot) => {
                      const key = `${d} ${slot}`, on = eatOut.includes(key);
                      return (
                        <button key={slot} onClick={() => toggleEatOut(key)}
                          style={{ padding: "8px 0", borderRadius: 10, border: `1px solid ${on ? t.amber : t.line}`, background: on ? "rgba(245,169,98,.15)" : "transparent", color: on ? t.amber : t.dim, fontSize: 13, fontWeight: 600 }}>
                          {on ? `Out · ${slot.toLowerCase()}` : slot.toLowerCase()}
                        </button>
                      );
                    })}
                  </React.Fragment>
                ))}
              </div>
            </Section>

            {AI_ON && <>
            <Section title="What you're going for" note="Describe it however you like — the AI reads this when planning.">
              <TextBox value={profile.goal_notes || ""} placeholder="e.g. lean and athletic, V-taper, want to lose the last bit of belly and face fat while keeping my lifts going"
                onSave={(v) => saveField("goal_notes", v)} />
            </Section>

            </>}

            <Section title="Recent changes" note="Step back through what you've changed, and undo to any point.">
                {/* Lives in Settings only: it was competing for space at the top of
                    three tabs he uses constantly. The arrows browse; Undo rewinds to
                    wherever they're parked. */}
                {undoStack.length > 0 && (
              <div style={{ background: t.card, border: `1px solid ${t.line}`, borderRadius: 14, padding: "10px 12px 12px", marginBottom: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: t.soft, textTransform: "uppercase", letterSpacing: ".1em" }}>Changes</span>
                  {undoStack.length > 1 && (
                    <span style={{ fontSize: 11.5, color: t.dim, fontFamily: "'JetBrains Mono',monospace" }}>{undoIdx + 1} of {undoStack.length}</span>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  {/* ← steps to older changes, → back towards the newest. */}
                  <button onClick={() => setUndoIdx((i) => Math.min(undoStack.length - 1, i + 1))}
                    disabled={undoIdx >= undoStack.length - 1}
                    style={{ background: "none", border: "none", color: undoIdx >= undoStack.length - 1 ? t.dim : t.text, fontSize: 19, padding: "2px 8px", opacity: undoIdx >= undoStack.length - 1 ? .35 : 1 }}>‹</button>
                  <span style={{ flex: 1, minWidth: 0, textAlign: "center", fontSize: 13.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {undoStack[undoIdx]?.msg}
                  </span>
                  <button onClick={() => setUndoIdx((i) => Math.max(0, i - 1))}
                    disabled={undoIdx === 0}
                    style={{ background: "none", border: "none", color: undoIdx === 0 ? t.dim : t.text, fontSize: 19, padding: "2px 8px", opacity: undoIdx === 0 ? .35 : 1 }}>›</button>
                </div>
                <Btn size="sm" kind="solid" style={{ width: "100%", marginTop: 9 }} onClick={() => rewind(undoIdx)}>
                  {undoIdx === 0 ? "Undo" : `Undo last ${undoIdx + 1} changes`}
                </Btn>
              </div>
            )}
            </Section>

            <Section title="Won't eat" note="Never planned. Add anything you don't want to see.">
              <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginBottom: (profile.dislikes || []).length ? 10 : 0 }}>
                {(profile.dislikes || []).map((d) => (
                  <span key={d} style={{ background: t.card, border: `1px solid ${t.line}`, borderRadius: 100, padding: "8px 8px 8px 14px", fontSize: 13.5, display: "inline-flex", alignItems: "center", gap: 6 }}>
                    {d}
                    <button onClick={async () => { const p = await store.removeDislike(d); setProfile(p); flash(`${d} allowed again`); }}
                      style={{ background: "none", border: "none", color: t.dim, fontSize: 17, padding: "0 4px", lineHeight: 1 }}>×</button>
                  </span>
                ))}
              </div>
              <QuickAdd placeholder="add something you won't eat…" onAdd={async (v) => { const p = await store.addDislike(v); setProfile(p); flash(`Won't plan ${v}`); }} />
            </Section>

            {(AI_ON || rules.length > 0) && <Section title="Other rules" note="Standing rules and cravings the planner is following. Remove any here.">
              {rules.length === 0 && <Empty>Nothing yet.</Empty>}
              {rules.map((r) => (
                <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 10, background: t.card, border: `1px solid ${t.line}`, borderRadius: 14, padding: "13px 14px" }}>
                  <span style={{ flex: 1, fontSize: 15 }}>{r.text}</span>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: r.kind === "craving" ? t.amber : t.teal, textTransform: "uppercase", letterSpacing: ".05em" }}>
                    {r.kind === "craving" ? "this week" : "always"}
                  </span>
                  <button onClick={async () => { await store.removeRule(r.id); await loadRules(); flash("Removed"); }}
                    style={{ background: "none", border: "none", color: t.dim, fontSize: 20 }}>×</button>
                </div>
              ))}
            </Section>}

            {AI_ON && <>
            <Section title="Food you love and won't touch" note="The AI reads this when planning and suggesting. It used to be hardcoded in the prompt.">
              <TextBox value={profile.food_notes || ""} placeholder="e.g. loves chicken, salmon, steak, eggs, mince. Fruit after dinner. Likes spicy. Cuisines: everything. Hates bland diet food."
                onSave={(v) => saveField("food_notes", v)} />
            </Section>

            <Section title="Anything else" note="Allergies, kitchen quirks, what you're bored of — anything the AI should know.">
              <TextBox value={profile.notes || ""} placeholder="e.g. sharing a freezer so not much space, bored of chicken breast, flatmate has a nut allergy"
                onSave={(v) => saveField("notes", v)} />
            </Section>

            </>}

            {session && (
              <Section title="Account" note={session.user.email}>
                <Btn kind="danger" size="md" style={{ width: "100%" }}
                  onClick={async () => { await store.signOut(); }}>Sign out</Btn>
              </Section>
            )}
          </>
        )}
      </div>

      {/* bottom tab bar */}
      <nav style={{ position: "fixed", bottom: 0, left: 0, right: 0, background: t.panel, borderTop: `1px solid ${t.line}`, display: "flex", paddingBottom: "env(safe-area-inset-bottom)", zIndex: 150 }}>
        {TABS.map((x) => (
          <button key={x.id} onClick={() => setTab(x.id)}
            style={{ flex: 1, height: 50, background: "none", border: "none", padding: "7px 0 5px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, color: tab === x.id ? t.peri : t.dim }}>
            <span style={{ fontSize: 18, lineHeight: 1 }}>{x.icon}</span>
            <span style={{ fontSize: 10.5, fontWeight: 600 }}>{x.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );

  async function loadWeekIfNeeded(offset) {
    const key = weekStartFor(offset, anchor);
    if (weeks[key]) return;
    try { const w = await store.getWeek(key); if (w?.plan) setWeeks((x) => ({ ...x, [key]: w.plan })); } catch {}
  }

  async function saveHob(k, level) {
    const next = { ...hob };
    if (level === null) delete next[k]; else next[k] = level;
    setProfile((p) => ({ ...p, hob_overrides: next }));
    await store.savePref("hob_overrides", next);
    flash(level === null ? `${HOB[k].label}: back to ${HOB[k].level}/9` : `${HOB[k].label}: ${level}/9 from now on`);
  }

  async function toggleEatOut(key) {
    const next = eatOut.includes(key) ? eatOut.filter((k) => k !== key) : [...eatOut, key];
    // Into the profile state too, so the draft week rebuilds around it.
    setProfile((p) => ({ ...p, eat_out: next }));
    await store.savePref("eat_out", next);
    flash(eatOut.includes(key) ? `${key} back on the plan` : `${key} left open for eating out`);
  }

  async function saveField(field, value) {
    const prevProfile = profile;
    const next = { ...profile, [field]: value };
    setProfile(next); setTargets(calculateTargets(next));
    try { await store.saveProfile({ [field]: value }); } catch { flash("Couldn't save"); return; }
    const was = prevProfile[field];
    flash("Saved. The next plan rebuilds around it.", async () => {
      const back = { ...next, [field]: was };
      setProfile(back); setTargets(calculateTargets(back));
      try { await store.saveProfile({ [field]: was }); } catch {}
    });
  }
  async function savePin(key, value) {
    const num = Number(value);
    const next = { ...pins, [key]: num > 0 ? Math.round(num) : null };
    if (!next[key]) delete next[key];
    const merged = { ...profile, target_override: next };
    setProfile(merged); setTargets(calculateTargets(merged));
    await store.savePref("target_override", next);
    flash(num > 0 ? `${key === "kcal" ? "Calories" : "Protein"} pinned at ${Math.round(num)}` : `${key === "kcal" ? "Calories" : "Protein"} back to automatic`,
      async () => { const back = { ...profile, target_override: pins }; setProfile(back); setTargets(calculateTargets(back)); await store.savePref("target_override", pins); });
  }
  async function resetPins() {
    const old = pins;
    const merged = { ...profile, target_override: {} };
    setProfile(merged); setTargets(calculateTargets(merged));
    await store.savePref("target_override", {});
    flash("Targets back to automatic", async () => { const back = { ...profile, target_override: old }; setProfile(back); setTargets(calculateTargets(back)); await store.savePref("target_override", old); });
  }
}

/* ---------------- small components ---------------- */
function Modal({ title, body, children, onClose }) {
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.75)", zIndex: 250, display: "flex", alignItems: "flex-end", justifyContent: "center", padding: "calc(env(safe-area-inset-top) + 16px) 16px calc(env(safe-area-inset-bottom) + 16px)" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: t.panel, border: `1px solid ${t.line}`, borderRadius: 20, padding: 24, width: "100%", maxWidth: 440, marginBottom: 8 }}>
        <h3 style={{ margin: "0 0 8px", fontSize: 19, fontWeight: 700 }}>{title}</h3>
        {body && <p style={{ fontSize: 14.5, color: t.soft, margin: "0 0 20px", lineHeight: 1.55 }}>{body}</p>}
        <div style={{ display: "flex", gap: 8 }}>{children}</div>
      </div>
    </div>
  );
}

function ManualSheet({ date, onClose, onSave }) {
  const [f, setF] = useState({ name: "", kcal: "", protein: "", carbs: "", fat: "" });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const box = { width: "100%", padding: "11px 12px", borderRadius: 10, background: t.card, border: `1px solid ${t.line}`, color: t.text, marginTop: 3, fontFamily: "'JetBrains Mono',monospace" };
  return (
    <Modal title="Log something else" body="Type the numbers you know. No estimating." onClose={onClose}>
      <div style={{ width: "100%" }}>
        <input autoFocus placeholder="what it was (optional)" value={f.name} onChange={set("name")} style={{ ...box, fontFamily: "inherit", marginTop: 0, marginBottom: 10 }} />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 8 }}>
          <label style={{ fontSize: 11, color: t.dim }}>kcal<input type="number" inputMode="decimal" value={f.kcal} onChange={set("kcal")} style={box} /></label>
          <label style={{ fontSize: 11, color: t.dim }}>protein g<input type="number" inputMode="decimal" value={f.protein} onChange={set("protein")} style={box} /></label>
          <label style={{ fontSize: 11, color: t.dim }}>carbs g (optional)<input type="number" inputMode="decimal" value={f.carbs} onChange={set("carbs")} style={box} /></label>
          <label style={{ fontSize: 11, color: t.dim }}>fat g (optional)<input type="number" inputMode="decimal" value={f.fat} onChange={set("fat")} style={box} /></label>
        </div>
        <div style={{ fontSize: 12, color: t.dim, marginBottom: 14 }}>Left blank, carbs and fat are filled in as a typical split.</div>
        <div style={{ display: "flex", gap: 8 }}>
          <Btn kind="good" size="lg" style={{ flex: 1 }} disabled={!(Number(f.kcal) > 0)} onClick={() => onSave(f)}>Log it</Btn>
          <Btn size="lg" onClick={onClose}>Cancel</Btn>
        </div>
      </div>
    </Modal>
  );
}

const Section = ({ title, note, children }) => (
  <div style={{ marginBottom: 26 }}>
    <div style={{ fontSize: 11, fontWeight: 700, color: t.soft, textTransform: "uppercase", letterSpacing: ".1em", marginBottom: 4 }}>{title}</div>
    {note && <div style={{ fontSize: 12.5, color: t.dim, marginBottom: 10 }}>{note}</div>}
    <div className="stack">{children}</div>
  </div>
);

const Empty = ({ children }) => <div style={{ fontSize: 14, color: t.dim, lineHeight: 1.5, padding: "4px 0" }}>{children}</div>;

const RuleRow = ({ text, onRemove }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 10, background: t.card, border: `1px solid ${t.line}`, borderRadius: 14, padding: "13px 14px" }}>
    <span style={{ flex: 1, fontSize: 15 }}>{text}</span>
    <button onClick={onRemove} style={{ background: "none", border: "none", color: t.dim, fontSize: 20 }}>×</button>
  </div>
);

function Field({ label, value, type = "text", options, onSave }) {
  const [v, setV] = useState(value ?? "");
  useEffect(() => setV(value ?? ""), [value]);
  const commit = () => { if (String(v) !== String(value)) onSave(v); };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, background: t.card, border: `1px solid ${t.line}`, borderRadius: 14, padding: "12px 14px" }}>
      <label style={{ flex: 1, fontSize: 14.5 }}>{label}</label>
      {type === "select" ? (
        <select value={v} onChange={(e) => { setV(e.target.value); onSave(e.target.value); }}
          style={{ background: t.cardHi, color: t.text, border: `1px solid ${t.line}`, borderRadius: 10, padding: "9px 11px", fontSize: 14 }}>
          {options.map(([val, lab]) => <option key={val} value={val}>{lab}</option>)}
        </select>
      ) : (
        <input type={type} value={v}
          onChange={(e) => { setV(e.target.value); if (type === "date") onSave(e.target.value); }}
          onBlur={commit} onKeyDown={(e) => e.key === "Enter" && e.target.blur()}
          style={{ width: type === "date" ? 160 : 88, background: t.cardHi, color: t.text, border: `1px solid ${t.line}`, borderRadius: 10, padding: "9px 11px", textAlign: "right", fontFamily: "'JetBrains Mono',monospace" }} />
      )}
    </div>
  );
}

function TextBox({ value, placeholder, onSave }) {
  const [v, setV] = useState(value || "");
  const [dirty, setDirty] = useState(false);
  useEffect(() => { setV(value || ""); setDirty(false); }, [value]);
  return (
    <div>
      <textarea value={v} onChange={(e) => { setV(e.target.value); setDirty(true); }} placeholder={placeholder} rows={3}
        style={{ width: "100%", background: t.card, border: `1px solid ${t.line}`, borderRadius: 14, padding: "13px 14px", color: t.text, resize: "vertical", lineHeight: 1.5 }} />
      {dirty && <Btn kind="primary" size="sm" style={{ marginTop: 8 }} onClick={() => { onSave(v); setDirty(false); }}>Save</Btn>}
    </div>
  );
}

function QuickAdd({ placeholder, onAdd }) {
  const [v, setV] = useState("");
  const go = () => { if (v.trim()) { onAdd(v.trim()); setV(""); } };
  return (
    <div style={{ display: "flex", gap: 8 }}>
      <input value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} placeholder={placeholder}
        style={{ flex: 1, background: t.card, border: `1px solid ${t.line}`, borderRadius: 13, padding: "13px 15px", color: t.text }} />
      <Btn kind="solid" size="md" onClick={go}>Add</Btn>
    </div>
  );
}

function AddItem({ onAdd }) {
  const [n, setN] = useState(""); const [q, setQ] = useState("");
  const go = () => { if (n.trim()) { onAdd(n.trim(), q.trim()); setN(""); setQ(""); } };
  return (
    <div style={{ display: "flex", gap: 8 }}>
      <input value={n} onChange={(e) => setN(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} placeholder="add your own item…"
        style={{ flex: 1, background: t.card, border: `1px solid ${t.line}`, borderRadius: 13, padding: "13px 15px", color: t.text }} />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="qty"
        style={{ width: 76, background: t.card, border: `1px solid ${t.line}`, borderRadius: 13, padding: "13px 12px", color: t.text }} />
      <Btn kind="solid" size="md" onClick={go}>Add</Btn>
    </div>
  );
}

/* ---------------- auth ---------------- */
function SignIn() {
  const [mode, setMode] = useState("in");        // "in" | "up"
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function go(e) {
    e?.preventDefault();
    if (busy || !email || !pw) return;
    setBusy(true); setMsg(null);
    try {
      if (mode === "up") {
        const s = await store.signUp(email.trim(), pw);
        // No session back means the project requires email confirmation.
        if (!s) setMsg({ ok: true, text: "Check your email to confirm, then sign in." });
      } else {
        await store.signIn(email.trim(), pw);
      }
    } catch (err) {
      // "Invalid login credentials" is the server's wording for a wrong
      // email or password; anything else is the database not answering.
      const m = err?.message || "";
      setMsg({ ok: false, text: /invalid login/i.test(m) ? "Wrong email or password." : /fetch|network|answering|load failed/i.test(m) ? "Can't reach the database. Check your signal and try again." : m || "That didn't work." });
    }
    setBusy(false);
  }

  const field = { width: "100%", padding: "13px 14px", borderRadius: 12, background: t.card, border: `1px solid ${t.line}`, color: t.text, marginBottom: 10 };
  return (
    <div style={{ background: t.bg, minHeight: "100dvh", color: t.text, fontFamily: "Inter,system-ui,-apple-system,sans-serif", display: "flex", alignItems: "center", justifyContent: "center", padding: "calc(env(safe-area-inset-top) + 24px) 18px calc(env(safe-area-inset-bottom) + 24px)" }}>
      <form onSubmit={go} style={{ width: "100%", maxWidth: 340 }}>
        <h1 style={{ fontSize: 25, fontWeight: 700, letterSpacing: "-.03em", margin: "0 0 4px" }}>zofood</h1>
        <p style={{ fontSize: 13.5, color: t.soft, margin: "0 0 22px", lineHeight: 1.5 }}>
          {mode === "up" ? "Create your account. Your plans, pantry and logs stay yours." : "Sign in to reach your plan."}
        </p>
        <input style={field} type="email" autoComplete="email" placeholder="email"
          value={email} onChange={(e) => setEmail(e.target.value)} />
        <input style={field} type="password" autoComplete={mode === "up" ? "new-password" : "current-password"}
          placeholder="password" value={pw} onChange={(e) => setPw(e.target.value)} />
        {msg && (
          <div style={{ fontSize: 13, color: msg.ok ? t.teal : t.coral, margin: "2px 0 12px", lineHeight: 1.45 }}>{msg.text}</div>
        )}
        <Btn kind="primary" size="lg" style={{ width: "100%" }} onClick={go} disabled={busy}>
          {busy ? "…" : mode === "up" ? "Create account" : "Sign in"}
        </Btn>
      </form>
    </div>
  );
}

/** Decides whether there's anyone to show the app to. Without Supabase
 *  configured the app runs on its in-memory store, which has no accounts.
 *
 *  The sign-in screen only appears when this device has no saved session at
 *  all. A saved session that can't be refreshed right now (no signal, the
 *  database waking up) gets a "reconnecting" screen that keeps retrying,
 *  rather than a login form for a session that was never lost. */
export default function Root() {
  const [session, setSession] = useState(undefined);   // undefined = checking, "retry" = saved but unreachable

  useEffect(() => {
    if (!store.isConfigured) { setSession(null); return; }
    let alive = true;
    const settle = (s) => { if (alive) setSession(s || (store.hasSavedSession() ? "retry" : null)); };
    store.getSession().then(settle).catch(() => settle(null));
    // A refresh that can't reach the server is retried inside the auth
    // library for up to half a minute before getSession answers, and that
    // was a blank screen. Say what's happening after a moment instead.
    const slow = setTimeout(() => { if (alive && store.hasSavedSession()) setSession((cur) => (cur === undefined ? "retry" : cur)); }, 2500);
    const off = store.onAuthChange(settle);
    // Ask the browser not to clear this site's storage. Safari wipes storage
    // for sites unused for 7 days; a home-screen app is exempt, and this asks
    // for the same treatment where it's offered.
    try { navigator.storage?.persist?.(); } catch {}
    return () => { alive = false; clearTimeout(slow); off(); };
  }, []);

  // While reconnecting, try again every few seconds and whenever the phone
  // comes back to the app or regains signal.
  useEffect(() => {
    if (session !== "retry") return;
    let alive = true;
    const again = () => store.getSession()
      .then((s) => { if (alive && s) setSession(s); else if (alive && !store.hasSavedSession()) setSession(null); })
      .catch(() => {});
    const timer = setInterval(again, 5000);
    const onVis = () => { if (document.visibilityState === "visible") again(); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("online", again);
    return () => { alive = false; clearInterval(timer); document.removeEventListener("visibilitychange", onVis); window.removeEventListener("online", again); };
  }, [session]);

  if (!store.isConfigured) return <App session={null} />;
  if (session === undefined) {
    return <div style={{ background: t.bg, minHeight: "100dvh" }} />;
  }
  if (session === "retry") {
    return (
      <div style={{ background: t.bg, minHeight: "100dvh", color: t.soft, fontFamily: "Inter,system-ui,-apple-system,sans-serif", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center", fontSize: 14, lineHeight: 1.5 }}>
        <div>Can't reach the database right now.<br />You're still signed in. Retrying…</div>
      </div>
    );
  }
  if (!session) return <SignIn />;
  return <App key={session.user.id} session={session} />;
}
